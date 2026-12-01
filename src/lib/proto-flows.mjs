// Builds the prototype library: 9 hand-scripted persona journeys plus one generated prototype per loan journey.
// Pure data in, data out. The browser renderer (src/proto) turns each step's screen spec into pixels.
import { FLOWS } from './proto-flows-persona.mjs';
import { loadProto } from './proto-bundle.mjs';
import { statusFor } from './ia.mjs';

export const COUNTRY_BRAND = { SG: 'pg-sg', MY: 'pg-my', TH: 'dd-th', VN: 'bds-vn', ID: 'loan-id' };
export const COUNTRY_NAME = { SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia' };
const MEDIUM_FOR = { consumer: { web: 'web', mweb: 'mweb', app: 'app' }, agent: { web: 'aweb', mweb: 'aweb', app: 'aapp' }, dev: { web: 'aweb', mweb: 'aweb', app: 'aapp' } };

const FORMATS = ['web', 'mweb', 'app'];
const arr = (x) => (Array.isArray(x) ? x : (x && x.journeys) || []);
const cut = (t, n) => (String(t || '').length > n ? String(t).slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : String(t || ''));

const KNOWN_PATH = {
  'pg-sg': { home: '/', suggest: '/', results: '/property-for-sale', agentdir: '/property-agent-singapore', agentprofile: '/agent/…', detail: '/listing/…', calc: '/mortgage/calculators/mortgage-repayment', homevalue: '/my-home', content: '/property-guides/…', list: '/myactivities/enquiries', menu: '/', account: '/user/profile' },
};
function urlFor(brand, layout, p, host) {
  p = p || {};
  const known = KNOWN_PATH[brand] || {};
  let path = known[layout];
  if (brand === 'pg-sg') {
    if (layout === 'results') path = p.kind === 'project' ? '/new-project-launch' : p.mode === 'rent' ? '/property-for-rent' : '/property-for-sale';
    if (layout === 'detail') path = p.kind === 'project' ? '/listing/project/…' : '/listing/…';
    if (layout === 'calc' && p.mode === 'afford') path = '/mortgage/affordability-calculator';
  }
  return `${host}${path || '/…'}`;
}

// status of one node in one brand and medium, honouring brand overrides written by the evidence mapping
export function statusOf(model, nodeId, brand, medium) {
  const n = model.byId[nodeId];
  if (!n) return 'u';
  return statusFor(n, brand, medium) || '-';
}
const WORD = { o: 'observed', r: 'reported', i: 'inferred', a: 'absent', u: 'unknown', p: 'proposed', '-': 'inferred' };
export function classify(chars, ext) {
  if (ext) return 'external';
  if (!chars.length) return 'external';
  if (chars.includes('a')) return 'absent';
  if (chars.includes('p')) return 'proposed';
  if (chars.includes('u')) return 'unknown';
  if (chars.includes('i') || chars.includes('-')) return 'inferred';
  if (chars.includes('r')) return 'reported';
  return 'observed';
}

function stageInfo(j) {
  return (j.stages || []).map((s) => ({ n: s.name, g: s.goal, e: s.emotion, pain: s.painPoints || [], opp: s.opportunities || [], role: s.propertyguruRole || '', th: s.thoughts || [], tp: s.touchpoints || [] }));
}

function finishStep(model, brandIn, sideIn, raw, i) {
  const brand = raw.brand || brandIn;
  const side = raw.side || sideIn;
  const nodes = raw.nodes || [];
  const st = {};
  const ns = {};
  for (const f of FORMATS) {
    const med = MEDIUM_FOR[side][f];
    const chars = nodes.map((id) => statusOf(model, id, brand, med));
    st[f] = classify(chars, raw.ext);
    ns[f] = chars.join('');
  }
  const out = {
    i,
    stage: raw.stage,
    title: raw.title,
    story: raw.story,
    nodes,
    st,
    ns,
    screen: { layout: raw.layout, brand: raw.brand || brand, p: raw.p || {}, hot: raw.hot || '', ov: raw.ov || null },
  };
  if (raw.ext) out.ext = raw.ext;
  if (raw.note) out.note = raw.note;
  if (raw.fmt) out.fmt = raw.fmt;
  if (raw.opp) out.opp = raw.opp;
  if (raw.src) out.src = raw.src;
  return out;
}

export function buildPersonaPrototypes({ model, journeys, brandsById }) {
  const out = [];
  for (const j of arr(journeys)) {
    const flow = FLOWS[j.id];
    if (!flow) continue;
    const brand = flow.brand;
    const host = (brandsById[brand] && brandsById[brand].domain) || 'propertyguru.com.sg';
    const steps = flow.steps.map((t, i) => {
      const [stage, layout, p, hot, title, story, nodes, o] = t;
      const opts = o || {};
      const raw = { stage, layout, p, hot, title, story, nodes, ...opts };
      const step = finishStep(model, brand, flow.side, raw, i);
      step.url = opts.url || urlFor(opts.brand || brand, layout, p, brandsById[opts.brand || brand] ? brandsById[opts.brand || brand].domain : host);
      return step;
    });
    out.push({
      id: j.id,
      kind: 'persona',
      side: flow.side,
      title: j.title,
      intro: j.scenario || '',
      personaId: j.personaId,
      personaIds: [j.personaId],
      country: (brand.startsWith('pg-my') ? 'MY' : brand === 'dd-th' ? 'TH' : brand === 'bds-vn' ? 'VN' : 'SG'),
      brand,
      stages: stageInfo(j),
      steps,
    });
  }
  return out;
}

export function buildLoanPrototypes({ model, lendingJourneys, brandsById }) {
  const P = loadProto(process.env.ORACLE_SRC || new URL('..', import.meta.url).pathname);
  const rulesText = (cc) => P.RULES[cc] || '';
  const out = [];
  for (const cc of Object.keys(lendingJourneys).sort()) {
    const brand = COUNTRY_BRAND[cc] || 'pg-sg';
    const host = (brandsById[brand] && brandsById[brand].domain) || 'propertyguru.com.sg';
    for (const j of arr(lendingJourneys[cc])) {
      const stages = (j.stages || []).map((s) => ({
        id: s.id, phase: s.phase, title: s.title, what: s.what, documents: s.documents || [], buyerActions: s.buyerActions || [], outputs: s.outputs || [], costs: s.costs || [],
        deadlines: (s.deadlines || []).slice(0, 3), risks: (s.risks || []).slice(0, 3), legal: (s.legal || []).slice(0, 3).map((l) => ({ point: l.point, ref: l.ref })), track: s.track || [], days: Array.isArray(s.durationDays) ? s.durationDays[0] : null,
      }));
      const phases = [];
      for (const s of stages) if (!phases.includes(s.phase)) phases.push(s.phase);
      const jmeta = { title: j.title, plain: j.plain, duration: j.typicalDuration };
      const raws = [];
      raws.push({ stage: 0, layout: 'detail', p: { i: 0, tab: 1 }, hot: 'afford', title: 'Start from a listing', story: 'A buyer is looking at a home. The mortgage module and the "Can I afford this property?" card on the listing are where a loan journey would start.', nodes: ['listing.mortgage', 'listing.afford'] });
      raws.push({ stage: 0, layout: 'calc', p: { mode: 'afford' }, hot: 'cta', title: 'Check what you can borrow', story: `The affordability check turns local lending rules into a plain borrowing estimate. ${rulesText(cc)}`, nodes: ['tools.afford', 'loans.afford'], note: 'An affordability calculator exists on PropertyGuru Singapore. Elsewhere this step is inferred.' });
      raws.push({ stage: 0, layout: 'loan-lenders', p: {}, hot: 'lender-0', title: 'Compare lenders and pre-qualify', story: 'A short comparison of loan packages for this country, with a soft pre-qualification. Rates in the prototype are placeholders, not offers.', nodes: ['loans.compare', 'loans.prequal'] });
      raws.push({ stage: 0, layout: 'loan-hub', p: { j: jmeta, stages: stages.map((s) => ({ title: s.title, phase: s.phase, days: s.days, documents: s.documents, what: s.what, deadlines: s.deadlines })), now: 0, cta: 'Start step 1' }, hot: 'next', title: 'Your loan journey, in one place', story: cut(j.plain, 260), nodes: ['loans.hub', 'loans.tracker'] });
      stages.forEach((s, k) => {
        raws.push({
          stage: k + 1,
          layout: 'loan-stage',
          p: { stage: s, phases, i: k, n: stages.length, cta: k === stages.length - 1 ? 'Finish journey' : 'Mark step done' },
          hot: 'done',
          title: s.title,
          story: cut(s.what, 300),
          nodes: ['loans.tracker', 'loans.docs', 'loans.remind'],
          opp: (j.stages[k] || {}).toolOpportunity || '',
          src: ((j.stages[k] || {}).sources || []).slice(0, 3).map((x) => ({ t: x.title, p: x.publisher, u: x.url, d: x.date })),
        });
      });
      const after = (j.afterCompletion || []).slice(0, 5);
      if (after.length) {
        raws.push({
          stage: stages.length + 1,
          layout: 'list',
          p: { kind: 'notifications', rows: after.map((a) => [a.title, cut(a.cadence + ': ' + a.what, 90), '']) },
          hot: 'row-0',
          title: 'After completion',
          story: 'The journey does not end at completion. Payments, rate reviews and insurance renewals continue, and reminders keep the buyer on track.',
          nodes: ['loans.remind', 'loans.refi', 'msg.push'],
        });
      }
      const steps = raws.map((r, i) => {
        const step = finishStep(model, brand, 'consumer', r, i);
        step.url = urlFor(brand, r.layout === 'loan-stage' || r.layout === 'loan-hub' || r.layout === 'loan-lenders' ? 'content' : r.layout, r.p, host).replace('/property-guides/…', '/home-loans/…');
        return step;
      });
      const stageNames = [{ n: 'Find and check', g: 'Look at a home and see what the loan could be', e: null, pain: [], opp: [], role: '', th: [], tp: [] }].concat(stages.map((s) => ({ n: s.title, g: cut(s.what, 140), e: null, pain: s.risks, opp: [], role: '', th: [], tp: s.who || [] })));
      if (after.length) stageNames.push({ n: 'After completion', g: 'Keep paying, reviewing and renewing', e: null, pain: [], opp: [], role: '', th: [], tp: [] });
      out.push({
        id: j.id,
        kind: 'loan',
        side: 'consumer',
        title: j.title,
        intro: j.plain || '',
        duration: j.typicalDuration || '',
        personaId: (j.personaIds || [])[0] || '',
        personaIds: j.personaIds || [],
        country: cc,
        brand,
        stages: stageNames,
        steps,
      });
    }
  }
  return out;
}

export function protoSummary(pr) {
  const mix = {};
  for (const s of pr.steps) mix[s.st.web] = (mix[s.st.web] || 0) + 1;
  return { id: pr.id, kind: pr.kind, side: pr.side, title: pr.title, personaId: pr.personaId, personaIds: pr.personaIds, country: pr.country, brand: pr.brand, steps: pr.steps.length, stages: pr.stages.length, mix };
}
