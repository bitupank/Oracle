// Shared helpers for the audit tools.
export function prepare(html, origin) {
  let h = html;
  // Remove the Wayback playback wrapper and restore original URLs.
  h = h.replace(/<script[^>]*web-static\.archive\.org[^>]*><\/script>/gi, '');
  h = h.replace(/<link[^>]*web-static\.archive\.org[^>]*>/gi, '');
  h = h.replace(/<script[^>]*>[^<]*__wm\.[\s\S]*?<\/script>/gi, '');
  h = h.replace(/<script>window\.RufflePlayer[\s\S]*?<\/script>/gi, '');
  h = h.replace(/<!-- BEGIN WAYBACK[\s\S]*?END WAYBACK TOOLBAR INSERT -->/gi, '');
  h = h.replace(/(?:https?:)?\/\/web\.archive\.org\/web\/\d+[a-z_]*\//g, '');
  h = h.replace(/\/web\/\d{10,}[a-z_]*\/(https?:\/\/)/g, '$1');
  if (!/<base\s/i.test(h)) h = h.replace(/<head([^>]*)>/i, `<head$1><base href="${origin}/">`);
  return h;
}

// People (agent names, avatars, licence numbers) and large listing photos are blurred in anything we publish.
export const ANON_CSS = `
[da-id="listing-card-v2-agent-name"],[da-id="listing-card-v2-agency-name"],[da-id="listing-card-v2-avatar"],[da-id="agent-name-heading"],[da-id="agent-photo-avatar"],[da-id="agent-job-title"],[da-id="agent-cea-number"],[da-id="agent-agency-license"],[da-id="agent-name"],[da-id="agent-avatar"],[da-id="agent-agency-name"],[da-id="agent-summary"] img,[da-id="hive-avatar"]{filter:blur(7px)!important}
`;
export async function anonymise(page) {
  await page.addStyleTag({ content: ANON_CSS });
  await page.evaluate(() => {
    document.querySelectorAll('img').forEach((i) => {
      const r = i.getBoundingClientRect();
      if (Math.max(i.naturalWidth || 0, r.width) >= 220 && r.height >= 90) i.style.setProperty('filter', 'blur(5px) saturate(.75)', 'important');
    });
  });
}
