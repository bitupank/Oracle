// API tokens for scripts and AI clients. Only a hash of each token is stored; the token itself is shown once, when it is created.
import crypto from 'node:crypto';
import { HttpError, randomId } from './http.mjs';
import { newToken, hashToken } from './secrets.mjs';

const ROLES = ['member', 'admin', 'read'];
const MAX_TOKENS = 200;
const TOUCH_MS = 60_000;
const TOKEN_SHAPE = /^orc_[A-Za-z0-9_-]{43}$/;
const ID_SHAPE = /^tok_[A-Za-z0-9_-]{1,32}$/;
const HASH_SHAPE = /^[0-9a-f]{64}$/;
const NO_HASH = Buffer.alloc(32);
const PRUNE_AFTER_MS = 90 * 24 * 3600 * 1000;
const MAX_LIFETIME_MS = 20 * 365 * 24 * 3600 * 1000;

export function createTokenStore({ store, secretBox, now = Date.now } = {}) {
  if (!store) throw new Error('The token store needs a data store.');
  const mint = secretBox?.newToken || newToken;
  const hashOf = secretBox?.hashToken || hashToken;
  const iso = (ms) => new Date(ms).toISOString();
  const pending = new Set();
  const touched = new Map(); // id -> when lastUsedAt was last written

  const docOf = (doc) => (Array.isArray(doc?.tokens) ? doc.tokens.filter((r) => r && typeof r === 'object') : []);

  function view(r) {
    const t = now();
    const expired = r.expiresAt && !(Date.parse(r.expiresAt) > t);
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt || null,
      lastUsedAt: r.lastUsedAt || null,
      revokedAt: r.revokedAt || null,
      createdBy: r.createdBy || null,
      status: r.revokedAt ? 'revoked' : expired ? 'expired' : 'active',
    };
  }

  async function create({ name, role, expiresAt, createdBy } = {}) {
    const label = String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!label || label.length > 80) throw new HttpError(400, 'Give the token a short name (1 to 80 characters) so you can recognise it later.', 'invalid_token_name');
    if (!ROLES.includes(role)) throw new HttpError(400, 'Choose a role for the token: read, member or admin.', 'invalid_token_role');
    let expires = null;
    if (expiresAt !== undefined && expiresAt !== null && expiresAt !== '') {
      const ms = typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt));
      if (!Number.isFinite(ms) || ms <= now()) throw new HttpError(400, 'The expiry date must be in the future.', 'invalid_token_expiry');
      if (ms > now() + MAX_LIFETIME_MS) throw new HttpError(400, 'The expiry date is too far away (20 years at most). Leave it empty for a token that does not expire.', 'invalid_token_expiry');
      expires = iso(ms);
    }
    const token = mint('orc');
    const record = {
      id: `tok_${randomId(9)}`,
      name: label,
      role,
      hash: hashOf(token),
      createdAt: iso(now()),
      expiresAt: expires,
      lastUsedAt: null,
      revokedAt: null,
      createdBy: createdBy ? String(createdBy).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 100) : null,
    };
    await store.update(
      'tokens',
      (doc) => {
        const t = now();
        const keep = docOf(doc).filter((r) => {
          const end = r.revokedAt || r.expiresAt;
          return !(end && t - Date.parse(end) > PRUNE_AFTER_MS);
        });
        if (keep.length >= MAX_TOKENS) throw new HttpError(400, 'There are too many API tokens. Revoke the ones you no longer use, then try again.', 'too_many_tokens');
        return { v: 1, tokens: [...keep, record] };
      },
      { v: 1, tokens: [] },
    );
    return { id: record.id, token, record: view(record) };
  }

  function touch(rec) {
    const t = now();
    const last = touched.get(rec.id) ?? (rec.lastUsedAt ? Date.parse(rec.lastUsedAt) : 0);
    if (t - last < TOUCH_MS) return;
    touched.set(rec.id, t);
    const job = store
      .update('tokens', (doc) => {
        const list = docOf(doc);
        const row = list.find((r) => r.id === rec.id);
        if (!row) return undefined;
        row.lastUsedAt = iso(t);
        return { ...doc, tokens: list };
      })
      .catch(() => {})
      .finally(() => pending.delete(job));
    pending.add(job);
  }

  async function verify(token) {
    if (typeof token !== 'string' || !TOKEN_SHAPE.test(token)) return null;
    const candidate = Buffer.from(hashOf(token), 'hex');
    const records = docOf(await store.read('tokens', null));
    let hit = null;
    // Compare against every record, without stopping at the first match, so timing does not reveal which one matched.
    for (const rec of records) {
      const stored = typeof rec.hash === 'string' && HASH_SHAPE.test(rec.hash) ? Buffer.from(rec.hash, 'hex') : NO_HASH;
      if (crypto.timingSafeEqual(stored, candidate) && !hit) hit = rec;
    }
    if (!hit || !ROLES.includes(hit.role) || hit.revokedAt) return null;
    if (hit.expiresAt && !(Date.parse(hit.expiresAt) > now())) return null;
    touch(hit);
    return view(hit);
  }

  async function list() {
    return docOf(await store.read('tokens', null))
      .map(view)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  }

  async function revoke(id) {
    if (typeof id !== 'string' || !ID_SHAPE.test(id)) return false;
    let found = false;
    await store.update(
      'tokens',
      (doc) => {
        const list = docOf(doc);
        const row = list.find((r) => r.id === id);
        if (!row) return undefined;
        found = true;
        if (!row.revokedAt) row.revokedAt = iso(now());
        return { ...doc, tokens: list };
      },
      { v: 1, tokens: [] },
    );
    return found;
  }

  // Waits for background lastUsedAt writes (tests and graceful shutdown).
  const flush = async () => { await Promise.allSettled([...pending]); };

  return { create, verify, list, revoke, flush };
}
