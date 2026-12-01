// Secrets for the Oracle server: authenticated encryption for cookies and stored credentials, plus API-token helpers.
// Nothing here logs anything. Errors are plain language and never contain key material.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PREFIX = 'v1.';
const MAX_CIPHERTEXT_CHARS = 2 * 1024 * 1024;
const MIN_KEY_CHARS = 16;
const SALT = Buffer.from('oracle-secretbox-salt-v1');

function plainError(message, code) {
  const e = new Error(message);
  e.code = code;
  return e;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

// Compares two strings in constant time. Both sides are hashed first so the length of the secret does not leak either.
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const da = crypto.createHash('sha256').update(a).digest();
  const db = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

// 256 random bits: `<prefix>_<43 base64url characters>`.
export function newToken(prefix = 'orc') {
  if (!/^[a-z][a-z0-9]{1,15}$/.test(String(prefix))) throw plainError('A token prefix must be 2 to 16 lowercase letters or digits.', 'bad_prefix');
  return `${prefix}_${crypto.randomBytes(32).toString('base64url')}`;
}

// Only the hash of an API token is ever stored. The token itself is random, so a plain SHA-256 is enough.
export function hashToken(token) {
  return sha256Hex(token);
}

// Safe to show in logs or screens: keeps a few characters so people can tell keys apart, never the whole secret.
export function redact(value) {
  const s = typeof value === 'string' ? value : '';
  if (!s) return '';
  return s.length < 16 ? '****' : `${s.slice(0, 3)}...${s.slice(-2)}`;
}

function loadOrCreateKeyFile(file) {
  const notes = [];
  const bad = (what) =>
    plainError(`The secret key file ${file} ${what}. Restore it from a backup, or delete it to start with a new key (secrets saved earlier will have to be entered again).`, 'bad_key_file');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (!fs.existsSync(file)) {
      // Write the complete file privately, then publish it atomically, so a second process never reads half a key.
      const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        fs.writeFileSync(tmp, `${crypto.randomBytes(32).toString('base64url')}\n`, { mode: 0o600, flag: 'wx' });
        fs.chmodSync(tmp, 0o600);
        try {
          fs.linkSync(tmp, file);
        } catch (e) {
          if (e.code !== 'EEXIST') throw e;
        }
      } finally {
        try { fs.unlinkSync(tmp); } catch { /* already gone */ }
      }
    }
    const fd = fs.openSync(file, 'r');
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.size > 4096) throw bad('is not a normal key file');
      if (process.platform !== 'win32' && (st.mode & 0o077) !== 0) {
        fs.fchmodSync(fd, 0o600);
        notes.push('The secret key file could be read by other users. It was restricted to the server account; consider replacing the key.');
      }
      const text = fs.readFileSync(fd, 'utf8').trim();
      if (!/^[A-Za-z0-9_-]{43,512}$/.test(text)) throw bad('is damaged');
      return { raw: Buffer.from(text, 'base64url'), notes };
    } finally {
      fs.closeSync(fd);
    }
  } catch (e) {
    if (e.code === 'bad_key_file') throw e;
    throw plainError(`The secret key file ${file} could not be read or created (${e.code || 'error'}). Check that the server account may write to that folder, or set ORACLE_SECRET_KEY instead.`, 'key_file_error');
  }
}

// key: a high-entropy secret from configuration (preferred in containers); keyFile: where a random key is kept otherwise (mode 0600).
// purpose binds a ciphertext to its use, so a cookie of one kind can never be replayed as another kind or as a stored secret.
export function createSecretBox({ key, keyFile } = {}) {
  let raw;
  let source;
  let notes = [];
  if (typeof key === 'string' && key.trim()) {
    if (key.length < MIN_KEY_CHARS) {
      throw plainError(`The secret key is too short. Use at least ${MIN_KEY_CHARS} characters; 32 or more random characters is better.`, 'weak_key');
    }
    raw = Buffer.from(key, 'utf8');
    source = 'config';
  } else {
    if (!keyFile) throw plainError('Set a secret key, or give a key file location so one can be created.', 'no_key');
    ({ raw, notes } = loadOrCreateKeyFile(path.resolve(String(keyFile))));
    source = 'file';
  }
  const derive = (info) => Buffer.from(crypto.hkdfSync('sha256', raw, SALT, Buffer.from(info), 32));
  const encKey = derive('oracle-secretbox-aes-256-gcm-v1');
  const macKey = derive('oracle-secretbox-hmac-v1');
  const fingerprint = derive('oracle-secretbox-fingerprint-v1').toString('hex').slice(0, 12);
  const aad = (purpose) => Buffer.from(`oracle-secretbox-v1|${purpose}`);
  const decryptFailed = () =>
    plainError('This saved value could not be decrypted. It may have been changed, or the secret key is not the one that saved it. Enter it again.', 'decrypt_failed');

  function encrypt(plain, purpose = '') {
    if (typeof plain !== 'string') throw plainError('Only text can be encrypted.', 'bad_input');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv, { authTagLength: 16 });
    cipher.setAAD(aad(purpose));
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return PREFIX + Buffer.concat([iv, body, cipher.getAuthTag()]).toString('base64url');
  }

  function decrypt(token, purpose = '') {
    if (typeof token !== 'string' || !token.startsWith(PREFIX) || token.length > MAX_CIPHERTEXT_CHARS) throw decryptFailed();
    const text = token.slice(PREFIX.length);
    if (!/^[A-Za-z0-9_-]+$/.test(text)) throw decryptFailed();
    const buf = Buffer.from(text, 'base64url');
    // Reject non-canonical encodings so every altered string fails, not just altered bytes.
    if (buf.length < 12 + 16 || buf.toString('base64url') !== text) throw decryptFailed();
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, buf.subarray(0, 12), { authTagLength: 16 });
      decipher.setAAD(aad(purpose));
      decipher.setAuthTag(buf.subarray(buf.length - 16));
      return Buffer.concat([decipher.update(buf.subarray(12, buf.length - 16)), decipher.final()]).toString('utf8');
    } catch {
      throw decryptFailed();
    }
  }

  // Keyed hash for values that must be bound to this server's key (for example, tying a session to the current admin token).
  const mac = (data) => crypto.createHmac('sha256', macKey).update(String(data)).digest('hex');

  return Object.freeze({ encrypt, decrypt, fingerprint, source, notes, mac, newToken, hashToken, redact, safeEqual });
}
