// Background refresh: a one-minute tick that refreshes due knowledge links and due radar sources, one job at a time.
export function createScheduler({ knowledge, radar, config, log }) {
  let timer = null;
  let running = false;
  const state = { enabled: config.scheduler.enabled, lastTickAt: null, lastKnowledge: null, lastRadar: null, startedAt: null };
  let radarNextAt = 0;

  // Each job is isolated: a failure in knowledge refresh must not stop the radar, and the other way round.
  async function tick() {
    if (running) return;
    running = true;
    state.lastTickAt = new Date().toISOString();
    try {
      try {
        const k = await knowledge.refreshDue();
        if (k.checked) {
          state.lastKnowledge = { at: new Date().toISOString(), ...k };
          log.info(`Knowledge refresh: ${k.checked} checked, ${k.changed} changed, ${k.failed} failed`);
        }
      } catch (e) {
        log.error(`Knowledge refresh failed: ${e.message}`);
      }
      if (radar && config.scheduler.radar && Date.now() >= radarNextAt) {
        radarNextAt = Date.now() + config.scheduler.radarIntervalMin * 60_000;
        try {
          const r = await radar.refresh({});
          state.lastRadar = { at: new Date().toISOString(), ...r };
          log.info(`Radar refresh: ${r.sources} sources, ${r.added} new items, ${r.failed} failed`);
        } catch (e) {
          log.error(`Radar refresh failed: ${e.message}`);
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    start() {
      if (!state.enabled || timer) return;
      state.startedAt = new Date().toISOString();
      // First tick after 20 s so startup stays quick; later ticks every minute.
      setTimeout(tick, 20_000).unref();
      timer = setInterval(tick, 60_000);
      timer.unref();
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
    runNow: tick,
    status: () => ({ ...state, running }),
  };
}
