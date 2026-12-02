// One heartbeat, with at most one running job of each kind.

// What the last runs say to anyone who cannot manage sources: counts only. Which source failed, and why, can name a member's private
// page or an internal host, so that detail goes only to members and admins.
const COUNT_FIELDS = {
  lastKnowledge: ['at', 'checked', 'changed', 'failed'],
  lastRadar: ['at', 'sources', 'ok', 'failed', 'notModified', 'added', 'skipped', 'durationMs'],
};
const countsOf = (run, fields) => (run ? Object.fromEntries(fields.filter((f) => f in run).map((f) => [f, run[f]])) : run);

export function createScheduler({ knowledge, radar, config, log }) {
  let timer = null;
  let first = null;
  let knowledgeJob = null, radarJob = null;
  const state = { enabled: config.scheduler.enabled, lastTickAt: null, lastKnowledge: null, lastRadar: null, startedAt: null };
  async function checkKnowledge() {
    try {
      const k = await knowledge.refreshDue();
      if (k.checked) {
        state.lastKnowledge = { at: new Date().toISOString(), ...k };
        log.info(`Knowledge refresh: ${k.checked} checked, ${k.changed} changed, ${k.failed} failed`);
      }
    } catch (e) { log.error(`Knowledge refresh failed: ${e.message}`); }
  }
  async function checkRadar() {
    try {
      // Re-read persisted due times on each tick, not once an hour: a restart or a late tick must not skip the next hour.
      const r = await radar.refresh({ background: true });
      if (r.sources) {
        state.lastRadar = { at: new Date().toISOString(), ...r };
        log.info(`Radar refresh: ${r.sources} sources, ${r.added} new items, ${r.failed} failed`);
      }
    } catch (e) { log.error(`Radar refresh failed: ${e.message}`); }
  }
  function tick() {
    state.lastTickAt = new Date().toISOString();
    if (!knowledgeJob) knowledgeJob = checkKnowledge().finally(() => { knowledgeJob = null; });
    if (radar && config.scheduler.radar && !radarJob) radarJob = checkRadar().finally(() => { radarJob = null; });
    return Promise.all([knowledgeJob, radarJob]);
  }

  return {
    start() {
      if (!state.enabled || first || timer) return;
      state.startedAt = new Date().toISOString();
      // First tick after 20 s so startup stays quick; later ticks every minute.
      first = setTimeout(() => {
        first = null;
        tick();
        timer = setInterval(tick, 60_000);
        timer.unref();
      }, 20_000);
      first.unref();
    },
    stop() { clearTimeout(first); clearInterval(timer); first = timer = null; },
    runNow: tick,
    // Counts only unless the caller asks for detail, so a new caller cannot leak by forgetting to filter.
    status: ({ detail = false } = {}) => ({
      ...state,
      ...(detail ? {} : { lastKnowledge: countsOf(state.lastKnowledge, COUNT_FIELDS.lastKnowledge), lastRadar: countsOf(state.lastRadar, COUNT_FIELDS.lastRadar) }),
      running: Boolean(knowledgeJob || radarJob),
    }),
  };
}
