/* PropertyGuru Oracle: prototype screen renderer, core. Pure string rendering, no DOM.
   Browser: window.PGProto. Tests load the bundle with node:vm. Parts: core, consumer, supply, loan. */
(function (root) {
  'use strict';
  const P = (root.PGProto = root.PGProto || {});
  P.layouts = P.layouts || {};
  P.FORMATS = {
    web: { w: 1440, h: 900, label: 'Desktop web' },
    mweb: { w: 390, h: 697, label: 'Mobile web' },
    app: { w: 390, h: 797, label: 'App' },
  };

  // ---------- utilities ----------
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const cx = (...a) => a.filter(Boolean).join(' ');
  const hash = (s) => {
    let h = 2166136261;
    s = String(s);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  const rand = (seed) => {
    let a = hash(seed);
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const num = (n, d) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 });
  const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  let uid = 0;
  const nid = (p) => (p || 'i') + ++uid;

  // ---------- icons (24x24, stroke) ----------
  const IC = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    heart: '<path d="M12 20.5s-8-4.9-9.4-10.2C1.5 6.6 4 4 7 4c2 0 3.8 1.1 5 3 1.2-1.9 3-3 5-3 3 0 5.5 2.6 4.4 6.3C20 15.6 12 20.5 12 20.5z"/>',
    'eye-off': '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-3.2 4"/><path d="M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 19 12 19c1.5 0 2.9-.4 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
    filter: '<path d="M4 5h16l-6.2 7.4V19l-3.6-2v-4.6z"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>',
    pin: '<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-4 4-6 8-6s7.2 2 8 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5c.7-3.5 3.2-5 6.5-5s5.8 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.5 0 4 1.2 4.5 4"/>',
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    whatsapp: '<path d="M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5z"/><path d="M9 8.5c.2 3 2.5 5.3 5.5 5.5l1.2-1.4-2-1-.9.8c-.9-.4-1.7-1.2-2.1-2.1l.8-.9-1-2z"/>',
    phone: '<path d="M6 3.5h3l1.5 4-2 1.2a11 11 0 0 0 6.8 6.8l1.2-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4 5.5a2 2 0 0 1 2-2z"/>',
    share: '<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-up': '<path d="m6 15 6-6 6 6"/>',
    'chevron-left': '<path d="m15 5-7 7 7 7"/>',
    'chevron-right': '<path d="m9 5 7 7-7 7"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    bed: '<path d="M3 18V7M3 14h18v4M21 14v-2.5A2.5 2.5 0 0 0 18.5 9H11v5"/><circle cx="7" cy="11" r="1.6"/>',
    bath: '<path d="M3 12h18v2.5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 12V6.5a2.5 2.5 0 0 1 4.7-1.2M7 19l-1 2M17 19l1 2"/>',
    area: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 12h8V4M12 16h8"/>',
    train: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12"/><circle cx="9.5" cy="14" r=".6"/><circle cx="14.5" cy="14" r=".6"/><path d="m8 20.5 2-4M16 20.5l-2-4"/>',
    bus: '<rect x="5" y="4" width="14" height="13" rx="2"/><path d="M5 11h14M7 20v-3M17 20v-3"/><circle cx="8.5" cy="14" r=".6"/><circle cx="15.5" cy="14" r=".6"/>',
    school: '<path d="m3 9 9-4.5L21 9l-9 4.5z"/><path d="M7 11.5V16c1.5 1.5 3 2 5 2s3.5-.5 5-2v-4.5"/>',
    bookmark: '<path d="M7 4h10v16l-5-3.5L7 20z"/>',
    sort: '<path d="M8 4v16m0 0-3-3m3 3 3-3M16 20V4m0 0-3 3m3-3 3 3"/>',
    building: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10.5 20.5v-4h3v4"/>',
    dollar: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9a2.5 2.5 0 0 0-2.5-1.5c-1.5 0-2.5.8-2.5 2s1 1.8 2.5 2 2.5.8 2.5 2-1 2-2.5 2A2.6 2.6 0 0 1 9.5 15M12 6v1.5M12 16.5V18"/>',
    file: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h5M9.5 15.5h5"/>',
    upload: '<path d="M12 16V5m0 0-4 4m4-4 4 4M5 19h14"/>',
    download: '<path d="M12 5v11m0 0-4-4m4 4 4-4M5 19h14"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>',
    star: '<path d="m12 3.8 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 17.1l-5.2 2.7 1-5.8L3.6 9.9l5.8-.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trending: '<path d="M3 17 9.5 10.5l4 4L21 7M15 7h6v6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    more: '<circle cx="12" cy="5.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="18.5" r="1.4"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    shield: '<path d="M12 3.5 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
    tag: '<path d="M3.5 12.5v-8h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.2"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.5 1 2.2 2 2.5C11 8 11.5 5.5 12 3z"/>',
    crown: '<path d="m4 8 4 4 4-6 4 6 4-4-1.5 10h-13z"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5h4a2 2 0 0 1 0 4h-4m0-4v7"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 16.8v.1"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    send: '<path d="M20.5 3.5 3.5 10.5l6.5 2.5 2.5 6.5z"/><path d="m10 13 4-4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2.5 2.5"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="17" r="2.2"/>',
    calculator: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 7.5h7M9 12h.1M12 12h.1M15 12h.1M9 16h.1M12 16h.1M15 16h.1"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4.5V9h4.5M4 13a8 8 0 0 0 14 4l2-2M20 19.5V15h-4.5"/>',
    locate: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
    wallet: '<path d="M4 7.5h14a2 2 0 0 1 2 2V19H6a2 2 0 0 1-2-2z"/><path d="M4 7.5V6a2 2 0 0 1 2-2h10v3.5M16 13.5h.1"/>',
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z"/>',
    layers: '<path d="m12 3.5 9 4.5-9 4.5L3 8z"/><path d="m3 12.5 9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3A4 4 0 0 0 11 18.6l1-1"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2M18 14v.1M14 19v1"/>',
    phoneapp: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    verified: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="m8 12.2 2.8 2.8L16 9.5" stroke="#fff"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18v3H3zM12 9v11M12 9c-2-4-6-3-5 0M12 9c2-4 6-3 5 0"/>',
    undo: '<path d="M9 8H5V4M5 8c2-3 5-4 8-3.5a7 7 0 1 1-7 10"/>',
  };
  const ic = (name, size, cls) =>
    `<svg class="pf-i${cls ? ' ' + cls : ''}" width="${size || 20}" height="${size || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IC[name] || IC.info}</svg>`;
  const mark = (size, color) =>
    `<svg class="pf-mark" width="${size || 28}" height="${size || 28}" viewBox="0 0 28 28" fill="none" stroke="${color || 'currentColor'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 14 14 4l10.5 10"/><path d="M3.5 21 14 11l10.5 10"/><path d="M8 15v9h12v-9"/></svg>`;

  // ---------- generated artwork ----------
  const SKY = [['#cfe3f5', '#f4f8fc'], ['#f8dcc2', '#fdf4e8'], ['#d7e6ee', '#eff5f8'], ['#e3d9f1', '#f7f2fb'], ['#c9e4e0', '#eef8f6']];
  const WALL = ['#e9e1d6', '#dfe6ee', '#ece4e0', '#e3ebe1', '#efe7d9'];
  const ACCENT = ['#c20000', '#cc8100', '#008549', '#0c59bc', '#9c24ff'];
  const BAND = ['#9db5d3', '#d0b6a8', '#a9c3a4', '#c8bfdc'];
  function art(kind, seed) {
    const r = rand(`${kind}:${seed}`);
    const id = nid('g');
    const sky = SKY[Math.floor(r() * SKY.length)];
    const defs = `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient><pattern id="${id}w" width="10" height="12" patternUnits="userSpaceOnUse"><rect x="2" y="2.5" width="6" height="7" rx="1" fill="#ffffff" opacity=".55"/></pattern></defs>`;
    let b = '';
    if (kind === 'interior') {
      const w = WALL[Math.floor(r() * WALL.length)];
      const sofa = ACCENT[Math.floor(r() * ACCENT.length)];
      b += `<rect width="400" height="300" fill="${w}"/><rect y="215" width="400" height="85" fill="#cdb99d"/><rect x="250" y="40" width="110" height="130" rx="4" fill="url(#${id}s)" stroke="#fff" stroke-width="6"/><path d="M305 40v130M250 105h110" stroke="#fff" stroke-width="4"/>`;
      b += `<rect x="40" y="150" width="150" height="62" rx="14" fill="${sofa}" opacity=".85"/><rect x="30" y="172" width="170" height="44" rx="12" fill="${sofa}"/><rect x="60" y="116" width="54" height="40" rx="8" fill="#fff" opacity=".35"/>`;
      b += `<rect x="228" y="200" width="62" height="16" rx="6" fill="#8c6c47"/><circle cx="352" cy="196" r="20" fill="#2f7d4f"/><rect x="348" y="205" width="8" height="26" fill="#6f5a40"/><rect x="40" y="60" width="90" height="46" rx="3" fill="#fff" opacity=".55"/>`;
    } else if (kind === 'plan') {
      b = `<rect width="400" height="300" fill="#f7f8fa"/><path d="M60 50h280v200H60zM60 140h130M190 50v90M190 190v60M260 140h80M260 140v110" fill="none" stroke="#3e4246" stroke-width="5" stroke-linejoin="round"/><path d="M110 140v10M190 160h10M260 200h10" stroke="#f7f8fa" stroke-width="9"/><path d="M80 80h60v40H80zM210 70h110v50H210z" fill="#e5ecff"/>`;
    } else if (kind === 'map') {
      b = `<rect width="400" height="300" fill="#eef1f4"/><path d="M-10 70 140 90 270 40 420 70M40 -10 70 120 40 310M200 -10 190 140 260 310M-10 210 130 190 420 230" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="M-10 150 420 130" stroke="#fff" stroke-width="7"/><path d="M230 160c40-20 90-10 110 30s-30 80-90 70-60-60-20-100z" fill="#cfe8d2"/><path d="M-10 250c60-20 120 10 190 30s140 10 240-10v50H-10z" fill="#cde4f4"/><circle cx="90" cy="60" r="26" fill="#dbeed9"/>`;
    } else {
      const n = kind === 'landed' ? 4 : kind === 'hdb' ? 3 : 5;
      b = `<rect width="400" height="300" fill="url(#${id}s)"/><circle cx="${60 + Math.floor(r() * 280)}" cy="${48 + Math.floor(r() * 24)}" r="${20 + Math.floor(r() * 10)}" fill="#fff" opacity=".7"/><rect y="244" width="400" height="56" fill="#9cb58c"/><rect y="262" width="400" height="38" fill="#7f8a92"/><path d="M0 276h400" stroke="#fff" stroke-width="2" stroke-dasharray="14 12" opacity=".7"/>`;
      if (kind === 'landed') {
        for (let i = 0; i < n; i++) {
          const x = 22 + i * 92, c = WALL[Math.floor(r() * WALL.length)], rf = BAND[Math.floor(r() * BAND.length)];
          b += `<rect x="${x}" y="150" width="84" height="94" fill="${c}"/><path d="M${x - 6} 152 ${x + 42} 108 ${x + 90} 152z" fill="${rf}" opacity=".85"/><rect x="${x + 12}" y="170" width="24" height="26" fill="#fff" opacity=".8"/><rect x="${x + 48}" y="170" width="24" height="26" fill="#fff" opacity=".8"/><rect x="${x + 34}" y="204" width="18" height="40" fill="#6f5a40"/>`;
        }
      } else if (kind === 'hdb') {
        for (let i = 0; i < n; i++) {
          const x = 14 + i * 124, h = 120 + Math.floor(r() * 70), c = WALL[Math.floor(r() * WALL.length)], band = BAND[Math.floor(r() * BAND.length)];
          b += `<rect x="${x}" y="${244 - h}" width="112" height="${h}" fill="${c}"/><rect x="${x}" y="${244 - h}" width="112" height="${h}" fill="url(#${id}w)"/><rect x="${x + 86}" y="${244 - h}" width="20" height="${h}" fill="${band}" opacity=".8"/>`;
        }
      } else {
        for (let i = 0; i < n; i++) {
          const x = 8 + i * 78, h = 90 + Math.floor(r() * 110), w = 64 + Math.floor(r() * 14);
          const c = i === 2 ? '#aebfd0' : ['#c6d2de', '#b5c4d3', '#d3dce6'][Math.floor(r() * 3)];
          b += `<rect x="${x}" y="${244 - h}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${244 - h}" width="${w}" height="${h}" fill="url(#${id}w)"/>`;
          if (i === 2) for (let k = 0; k < 4; k++) b += `<rect x="${x - 4}" y="${244 - h + 18 + k * 36}" width="${w + 8}" height="5" fill="#fff" opacity=".8"/>`;
        }
      }
      for (let i = 0; i < 3; i++) b += `<circle cx="${30 + Math.floor(r() * 340)}" cy="238" r="${8 + Math.floor(r() * 6)}" fill="#4f8a55"/>`;
    }
    return `<svg class="pf-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${defs}${b}</svg>`;
  }
  const photo = (kind, seed, o) => {
    o = o || {};
    return `<div class="pf-photo${o.cls ? ' ' + o.cls : ''}">${art(kind, seed)}${o.inner || ''}</div>`;
  };

  // ---------- brands ----------
  const D = (label, drop) => ({ l: label, drop: !!drop });
  P.BRANDS = {
    'pg-sg': { id: 'pg-sg', name: 'PropertyGuru', domain: 'propertyguru.com.sg', country: 'SG', cur: 'S$', color: '#c20000', cg: true,
      nav: [D('Buy', 1), D('Rent', 1), D('Sell', 1), D('New Launch'), D('Find Agent'), D('Guides'), D('More', 1)],
      intents: ['Buy', 'Rent', 'Sell', 'Home Value'], ph: 'Search Condos like Rivergate', quick: ['Property type', 'Price', 'Bedroom'],
      tabs: [['Home', 'home'], ['Saved', 'heart'], ['Inbox', 'chat'], ['More', 'menu']], area: 'sqft', unit: 'psf', agentLabel: 'CEA registration' },
    'pg-my': { id: 'pg-my', name: 'PropertyGuru', domain: 'propertyguru.com.my', country: 'MY', cur: 'RM', color: '#c20000',
      nav: [D('Buy', 1), D('Rent', 1), D('New Projects'), D('Guides'), D('More', 1)],
      intents: ['Buy', 'Rent'], ph: 'Search for a location, project or address', quick: ['All Residential', 'Price', 'Bedroom'], resTabs: ['All', 'New Projects', 'Auction Properties'], hdr: { post: 'Post a listing' },
      tabs: [['Home', 'home'], ['My Activities', 'heart'], ['More', 'menu']], area: 'sqft', unit: 'psf', agentLabel: 'REN / E number' },
    'ip-my': { id: 'ip-my', name: 'iProperty', domain: 'iproperty.com.my', country: 'MY', cur: 'RM', color: '#0057d9',
      nav: [D('Buy', 1), D('Rent', 1), D('New Launches'), D('Guides & Insights', 1), D('Events', 1), D('For Agents')],
      intents: ['Buy', 'Rent'], ph: 'Search for a location, project or address', quick: ['Property type', 'Price', 'Bedroom'], hdr: { post: 'Post a listing' },
      tabs: [['Home', 'home'], ['Saved', 'heart'], ['Me', 'user']], area: 'sqft', unit: 'psf', agentLabel: 'REN / E number' },
    'dd-th': { id: 'dd-th', name: 'DDproperty', domain: 'ddproperty.com', country: 'TH', cur: '฿', color: '#c20000',
      nav: [D('Buy'), D('Rent'), D('New Projects'), D('Commercial'), D('Guides'), D('Advertise with us')],
      intents: ['Buy', 'Rent'], ph: 'Search by project, area or BTS/MRT', quick: ['Property type', 'Price', 'Bedroom'],
      tabs: [['Home', 'home'], ['My Activities', 'heart'], ['More', 'menu']], area: 'sqm', unit: 'per sqm', agentLabel: 'Agent' },
    'bds-vn': { id: 'bds-vn', name: 'Batdongsan', domain: 'batdongsan.com.vn', country: 'VN', cur: '₫', color: '#c20000',
      nav: [D('Nhà đất bán', 1), D('Nhà đất cho thuê', 1), D('Dự án', 1), D('Tin tức'), D('Wiki BĐS'), D('Phân tích đánh giá'), D('Danh bạ')],
      intents: ['Mua bán', 'Cho thuê', 'Dự án'], ph: 'Search by district, project or street', quick: ['Property type', 'Price', 'Area'], resTabs: [], hdr: { install: 'Tải ứng dụng', login: 'Đăng nhập', getApp: 'Mở App', post: 'Đăng tin' },
      tabs: [['Home', 'home'], ['Saved', 'heart'], ['Post', 'plus'], ['Account', 'user']], area: 'm²', unit: 'per m²', agentLabel: 'Broker' },
    'loan-id': { id: 'loan-id', name: 'PropertyGuru', domain: 'concept.propertyguru.example', country: 'ID', cur: 'Rp', color: '#c20000', concept: true,
      nav: [D('Buy', 1), D('Rent', 1), D('Home loans'), D('Guides'), D('More', 1)], intents: ['Buy', 'Rent', 'Home loans'], ph: 'Search by area or project', quick: ['Property type', 'Price', 'Bedroom'],
      tabs: [['Home', 'home'], ['Saved', 'heart'], ['Loans', 'calculator'], ['More', 'menu']], area: 'm²', unit: 'per m²', agentLabel: 'Agent' },
    'agentnet-sg': { id: 'agentnet-sg', name: 'PropertyGuru AgentNet', domain: 'agentnet.propertyguru.com.sg', country: 'SG', cur: 'S$', color: '#cf3329', supply: true,
      tabs: [['Dashboard', 'home'], ['Listings', 'list'], ['Leads', 'mail'], ['More', 'menu']], area: 'sqft', unit: 'psf' },
    'agentnet-my': { id: 'agentnet-my', name: 'PropertyGuru AgentNet', domain: 'agentnet.propertyguru.com.my', country: 'MY', cur: 'RM', color: '#cf3329', supply: true,
      tabs: [['Dashboard', 'home'], ['Listings', 'list'], ['Leads', 'mail'], ['More', 'menu']], area: 'sqft', unit: 'psf' },
    'agentnet-th': { id: 'agentnet-th', name: 'DDproperty AgentNet', domain: 'agentnet.ddproperty.com', country: 'TH', cur: '฿', color: '#cf3329', supply: true,
      tabs: [['Dashboard', 'home'], ['Listings', 'list'], ['Leads', 'mail'], ['More', 'menu']], area: 'sqm', unit: 'per sqm' },
    'agentnet-vn': { id: 'agentnet-vn', name: 'Batdongsan', domain: 'batdongsan.com.vn', country: 'VN', cur: '₫', color: '#cf3329', supply: true,
      tabs: [['Dashboard', 'home'], ['Listings', 'list'], ['Leads', 'mail'], ['Account', 'user']], area: 'm²', unit: 'per m²' },
  };
  const brandOf = (id, fallback) => P.BRANDS[id] || P.BRANDS[fallback] || P.BRANDS['pg-sg'];

  // ---------- money ----------
  const price = (n, b, o) => {
    o = o || {};
    const c = b.cur;
    if (c === '₫') return n >= 1e9 ? `${num(n / 1e9, n % 1e9 ? 2 : 0)} billion ₫` : `${num(n / 1e6)} million ₫`;
    if (c === 'Rp') return n >= 1e9 ? `Rp ${num(n / 1e9, 2)} billion` : `Rp ${num(n / 1e6)} million`;
    return `${c} ${num(n)}${o.suffix || ''}`;
  };

  // ---------- components ----------
  const hot = (ctx, key) => (ctx && ctx.hot && (ctx.hot === key || String(ctx.hot).split(',').indexOf(key) >= 0) ? ' data-hot="1"' : '');
  const isHot = (ctx, key) => !!(ctx && ctx.hot && (ctx.hot === key || String(ctx.hot).split(',').indexOf(key) >= 0));
  const btn = (label, o) => {
    o = o || {};
    const tag = o.href ? 'a' : 'button';
    return `<${tag} ${o.href ? 'href="#"' : 'type="button"'} class="${cx('pf-btn', 'pf-btn--' + (o.kind || 'primary'), o.size && 'pf-btn--' + o.size, o.block && 'pf-btn--block', o.cls)}"${o.hot ? ' data-hot="1"' : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${o.icon ? ic(o.icon, o.isz || 18) : ''}${label ? `<span>${esc(label)}</span>` : ''}${o.after ? ic(o.after, 16) : ''}</${tag}>`;
  };
  const iconBtn = (icon, label, o) => {
    o = o || {};
    return `<button type="button" class="${cx('pf-ibtn', o.kind && 'pf-ibtn--' + o.kind, o.cls)}" aria-label="${esc(label)}"${o.hot ? ' data-hot="1"' : ''}${o.pressed !== undefined ? ` aria-pressed="${!!o.pressed}"` : ''}>${ic(icon, o.size || 20)}${o.dot ? '<i class="pf-dot"></i>' : ''}</button>`;
  };
  const pill = (label, o) => {
    o = o || {};
    return `<button type="button" class="${cx('pf-pill', o.on && 'is-on', o.cls)}"${o.hot ? ' data-hot="1"' : ''}${o.on !== undefined ? ` aria-pressed="${!!o.on}"` : ''}>${o.icon ? ic(o.icon, 18) : ''}<span>${esc(label)}</span>${o.badge ? `<b class="pf-badge-n">${esc(o.badge)}</b>` : ''}${o.caret ? ic('chevron-down', 16) : ''}</button>`;
  };
  const tabs = (items, active, o) => {
    o = o || {};
    return `<div class="${cx('pf-tabs', o.cls)}" role="tablist"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${items
      .map((t, i) => `<button type="button" role="tab" aria-selected="${i === active}" class="pf-tab${i === active ? ' is-active' : ''}"${o.hot === i ? ' data-hot="1"' : ''}>${esc(t)}</button>`)
      .join('')}</div>`;
  };
  const seg = (items, active, o) => {
    o = o || {};
    return `<div class="${cx('pf-seg', o.cls)}" role="group"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${items
      .map((t, i) => `<button type="button" class="${cx('pf-seg__b', i === active && 'is-on')}" aria-pressed="${i === active}"${o.hot === i ? ' data-hot="1"' : ''}>${o.icons ? ic(o.icons[i], 18) : ''}<span>${esc(t)}</span></button>`)
      .join('')}</div>`;
  };
  const field = (label, value, o) => {
    o = o || {};
    return `<div class="${cx('pf-field', o.cls)}"><span class="pf-label">${esc(label)}</span><div class="${cx('pf-input', o.focus && 'is-focus', o.state && 'is-' + o.state)}">${o.icon ? ic(o.icon, 18) : ''}<input type="${o.type || 'text'}" value="${esc(value)}" placeholder="${esc(o.ph || '')}" aria-label="${esc(label)}" readonly${o.hot ? ' data-hot="1"' : ''}>${o.suffix ? `<span class="pf-suffix">${esc(o.suffix)}</span>` : ''}</div>${o.help ? `<p class="pf-help${o.state === 'error' ? ' is-error' : ''}">${esc(o.help)}</p>` : ''}</div>`;
  };
  const toggle = (label, on, o) => `<div class="pf-toggle"><span>${o && o.icon ? ic(o.icon, 20) : ''}${esc(label)}</span><button type="button" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" class="pf-sw${on ? ' is-on' : ''}"${o && o.hot ? ' data-hot="1"' : ''}><i></i></button></div>`;
  const badge = (label, tone, icon) => `<span class="pf-badge pf-badge--${tone || 'grey'}">${icon ? ic(icon, 14) : ''}${esc(label)}</span>`;
  const AV = ['#5b2a72', '#00113d', '#0c59bc', '#008549', '#942f00', '#7a4d00'];
  const initials = (n) => String(n).replace(/[^A-Za-z ]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const avatar = (name, o) => {
    o = o || {};
    return `<span class="${cx('pf-av', o.cls)}" style="--av:${o.color || AV[hash(name) % AV.length]};${o.size ? `width:${o.size}px;height:${o.size}px;font-size:${Math.round(o.size / 2.6)}px` : ''}" aria-hidden="true">${esc(initials(name))}</span>`;
  };
  const stars = (r, n) => `<span class="pf-rate">${ic('star', 14)}<b>${esc(r)}</b>${n != null ? `<i>(${esc(n)})</i>` : ''}</span>`;
  const callout = (text, tone, icon) => `<div class="pf-callout pf-callout--${tone || 'blue'}">${icon ? ic(icon, 18) : ''}<p>${text}</p></div>`;
  const section = (title, body, o) => `<section class="${cx('pf-sec', o && o.cls)}"${o && o.id ? ` id="${o.id}"` : ''}>${title ? `<h2 class="pf-h2">${esc(title)}</h2>` : ''}${body}</section>`;
  const kv = (items) => `<dl class="pf-kv">${items.map((x) => `<div><dt>${esc(x[0])}</dt><dd>${x[2] ? x[1] : esc(x[1])}</dd></div>`).join('')}</dl>`;
  const table = (cols, rows, o) => `<table class="${cx('pf-table', o && o.cls)}"><thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const spark = (data, o) => {
    o = o || {};
    const w = o.w || 84, h = o.h || 28, mx = Math.max.apply(null, data), mn = Math.min.apply(null, data), rg = mx - mn || 1;
    const pts = data.map((v, i) => `${(i / (data.length - 1)) * (w - 6) + 3},${h - 4 - ((v - mn) / rg) * (h - 8)}`);
    const last = pts[pts.length - 1].split(',');
    return `<svg class="pf-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || 'Trend line')}"><polyline points="${pts.join(' ')}" fill="none" stroke="${o.color || '#008549'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${o.color || '#008549'}"/></svg>`;
  };
  const split = (parts) => {
    const tot = parts.reduce((s, p) => s + p.v, 0) || 1;
    const cols = ['#0c59bc', '#0b6b66', '#cc8100', '#9c24ff'];
    return `<div class="pf-split"><div class="pf-split__bar" role="img" aria-label="${esc(parts.map((p) => `${p.l} ${Math.round((p.v / tot) * 100)}%`).join(', '))}">${parts
      .map((p, i) => `<span style="width:${(p.v / tot) * 100}%;background:${p.c || cols[i % cols.length]}">${Math.round((p.v / tot) * 100)}%</span>`)
      .join('')}</div><ul>${parts.map((p, i) => `<li><i style="background:${p.c || cols[i % cols.length]}"></i>${esc(p.l)}<b>${esc(p.t || '')}</b></li>`).join('')}</ul></div>`;
  };
  const timeline = (steps) => `<ol class="pf-tl">${steps.map((s) => `<li class="${cx(s.state && 'is-' + s.state)}"><i>${s.state === 'done' ? ic('check', 14) : ''}</i><div><b>${esc(s.t)}</b>${s.d ? `<span>${esc(s.d)}</span>` : ''}${s.meta ? `<em>${esc(s.meta)}</em>` : ''}</div></li>`).join('')}</ol>`;
  const stepper = (labels, active) => `<ol class="pf-stepper" aria-label="Progress">${labels.map((l, i) => `<li class="${cx(i < active && 'is-done', i === active && 'is-now')}"${i === active ? ' aria-current="step"' : ''}><i>${i < active ? ic('check', 12) : i + 1}</i><span>${esc(l)}</span></li>`).join('')}</ol>`;
  const checklist = (items) => `<ul class="pf-check">${items.map((t) => {
    const o = typeof t === 'string' ? { t: t } : t;
    return `<li class="${cx(o.done && 'is-done')}"><i>${o.done ? ic('check', 14) : ''}</i><span>${esc(o.t)}${o.d ? `<small>${esc(o.d)}</small>` : ''}</span>${o.tag ? badge(o.tag, o.tone || 'grey') : ''}</li>`;
  }).join('')}</ul>`;

  // ---------- chrome helpers ----------
  const logo = (b, o) => {
    o = o || {};
    return `<a class="pf-logo" href="#" aria-label="${esc(b.name)} home">${mark(o.size || 30, b.color)}<span class="pf-logo__t">${esc(b.name)}</span></a>`;
  };
  const crumbs = (items) => `<nav class="pf-crumbs" aria-label="Breadcrumb">${items.map((t, i) => (i < items.length - 1 ? `<a href="#">${esc(t)}</a><span aria-hidden="true">/</span>` : `<a href="#" aria-current="page">${esc(t)}</a>`)).join('')}</nav>`;

  Object.assign(P, { initials, esc, cx, hash, rand, num, arr, nid, ic, mark, art, photo, brandOf, price, hot, isHot, btn, iconBtn, pill, tabs, seg, field, toggle, badge, avatar, initials, stars, callout, section, kv, table, spark, split, timeline, stepper, checklist, logo, crumbs, D, IC });
})(typeof self !== 'undefined' ? self : this);
