// SVG helpers for infographics. Pure string templates, brand palette, accessible titles.
export const C = {
  red: '#c20000', redBright: '#ff0f0f', redLight: '#ffc7c3', redLightest: '#fff0f0', redDark: '#940000',
  ink: '#1c1f22', ink2: '#3e4246', muted: '#5a6067', muted2: '#737d87', line: '#dde1e7', grey: '#eff1f5', grey2: '#f7f8fa',
  navy: '#00113d', navyLight: '#e5ecff', blue: '#0071ea', blueDark: '#0c59bc',
  green: '#008549', greenDark: '#005730', greenLight: '#e5fff4', orange: '#cc4100', orangeDark: '#942f00', orangeLight: '#ffeee5',
  purple: '#9c24ff', purpleDark: '#5a00a3', purpleLight: '#f8f0ff', gold: '#cc8100', goldLight: '#fff6e0', white: '#fff',
};
export const SERIES = [C.red, C.navy, C.orange, C.green, C.purple, C.blue, C.gold, C.muted2];
export const FONT_HEAD = "Poppins, Inter, 'Segoe UI', Arial, sans-serif";
export const FONT_BODY = "Inter, 'Segoe UI', Arial, sans-serif";

export function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Greedy word wrap using an average character width (px per char at the given font size).
export function wrap(text, maxWidthPx, fontSize, factor = 0.56) {
  const maxChars = Math.max(4, Math.floor(maxWidthPx / (fontSize * factor)));
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

export function textLines(lines, x, y, { size = 14, lh = 1.3, anchor = 'start', fill = C.ink, weight = 400, family = '' } = {}) {
  return lines
    .map((l, i) => `<text x="${x}" y="${(y + i * size * lh).toFixed(1)}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}"${family ? ` font-family="${family}"` : ''}>${esc(l)}</text>`)
    .join('');
}

function roundHalfUp(v, d) {
  if (String(v).includes('e')) return Number(v.toFixed(d));
  const r = Math.round(Number(`${Math.abs(v)}e${d}`));
  return Math.sign(v) * Number(`${r}e-${d}`);
}

export function fmtNum(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return roundHalfUp(v, digits > 1 ? 1 : 0).toFixed(digits > 1 ? 1 : 0).replace(/\.0$/, '');
  return roundHalfUp(v, digits).toFixed(digits).replace(/\.0+$/, '');
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * p;
}

// Axis range rounded outward to a "nice" step so ticks fall on round numbers.
export function niceScale(min, max, count = 4) {
  const range = max - min || 1;
  const raw = range / count;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  return { min: Math.floor(min / step + 1e-9) * step, max: Math.ceil(max / step - 1e-9) * step, step };
}

// Lay legend items out in rows that wrap inside [x, maxX].
function legendRows(items, x, maxX, size = 12.5) {
  const rows = [[]];
  let lx = x;
  items.forEach((it) => {
    const w = 18 + String(it.name).length * size * 0.56 + 20;
    if (lx + w > maxX && rows[rows.length - 1].length) {
      rows.push([]);
      lx = x;
    }
    rows[rows.length - 1].push({ ...it, x: lx });
    lx += w;
  });
  return rows;
}

// Frame with title, subtitle, source line and brand tag.
export function poster({ id, w = 1200, h = 675, title, subtitle = '', body, source = '', asOf = '', accent = C.red }) {
  const tLines = wrap(title, w - 96, 30, 0.58);
  const titleSvg = textLines(tLines, 48, 62, { size: 30, lh: 1.15, weight: 600, family: FONT_HEAD });
  const subY = 62 + (tLines.length - 1) * 34 + 30;
  const subLines = wrap(subtitle, w - 96, 15);
  const sub = textLines(subLines, 48, subY, { size: 15, fill: C.muted });
  const srcLines = wrap(source, w - 420, 11.5);
  if (srcLines.length > 2) console.warn(`! infographic ${id}: source note is ${srcLines.length} lines and would be cut to 2; shorten it`);
  const srcSvg = textLines(srcLines.slice(0, 2), 48, h - 30 - (Math.min(2, srcLines.length) - 1) * 15, { size: 11.5, fill: C.muted });
  return {
    contentTop: subY + subLines.length * 20 + 14,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t-${id} d-${id}" font-family="${FONT_BODY}"><title id="t-${id}">${esc(title)}</title><desc id="d-${id}">${esc(subtitle)}</desc><rect width="${w}" height="${h}" fill="#fff"/><rect width="${w}" height="8" fill="${accent}"/>${titleSvg}${sub}${typeof body === 'function' ? '' : body}${srcSvg}<text x="${w - 48}" y="${h - 18}" text-anchor="end" font-size="12" font-weight="600" fill="${C.red}" font-family="${FONT_HEAD}">PropertyGuru Oracle${asOf ? ' · ' + esc(asOf) : ''}</text></svg>`,
  };
}

// Convenience: build a poster whose body depends on the computed content top.
export function makePoster(opts, bodyFn) {
  const probe = poster({ ...opts, body: '' });
  const body = bodyFn(probe.contentTop);
  return poster({ ...opts, body }).svg;
}

export function stackedBars({ x, y, w, h, categories, series, unit = '', showTotals = true, legend = true, labelMin = 0.07, digits = 1, max: maxIn, ticks: ticksIn }) {
  const totals = categories.map((_, i) => series.reduce((s, sr) => s + (sr.values[i] || 0), 0));
  const max = maxIn || niceMax(Math.max(1, ...totals) * 1.08);
  const ticks = ticksIn || 5;
  const left = 54;
  const bottom = 34;
  const rows = legend ? legendRows(series.map((s, si) => ({ name: s.name, color: s.color || SERIES[si % SERIES.length] })), x + left, x + w - (unit ? 70 : 4)) : [];
  const top = legend ? rows.length * 20 + 12 : 0;
  const ph = h - bottom - top;
  const pw = w - left - 10;
  let out = '';
  for (let t = 0; t <= ticks; t++) {
    const v = (max / ticks) * t;
    const yy = y + top + ph - (v / max) * ph;
    out += `<line x1="${x + left}" x2="${x + left + pw}" y1="${yy}" y2="${yy}" stroke="${t === 0 ? C.ink2 : C.line}" stroke-width="${t === 0 ? 1.4 : 1}"/><text x="${x + left - 8}" y="${yy + 4}" font-size="12" fill="${C.muted}" text-anchor="end">${fmtNum(v, 0)}</text>`;
  }
  const slot = pw / categories.length;
  const bw = Math.min(70, slot * 0.62);
  categories.forEach((cat, i) => {
    let acc = 0;
    const bx = x + left + slot * i + (slot - bw) / 2;
    series.forEach((sr, si) => {
      const v = sr.values[i];
      if (!v) return;
      const bh = (v / max) * ph;
      const by = y + top + ph - ((acc + v) / max) * ph;
      out += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${sr.color || SERIES[si % SERIES.length]}" rx="${si === series.length - 1 ? 3 : 0}"><title>${esc(sr.name)} ${esc(cat)}: ${fmtNum(v, digits)} ${esc(unit)}</title></rect>`;
      if (bh > ph * labelMin && bw > 38) out += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + bh / 2 + 4).toFixed(1)}" font-size="11.5" fill="#fff" text-anchor="middle" font-weight="600">${fmtNum(v, digits)}</text>`;
      acc += v;
    });
    if (showTotals && totals[i] > 0) out += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(y + top + ph - (totals[i] / max) * ph - 8).toFixed(1)}" font-size="13" font-weight="700" fill="${C.ink}" text-anchor="middle" font-family="${FONT_HEAD}">${fmtNum(totals[i], digits)}</text>`;
    out += `<text x="${(bx + bw / 2).toFixed(1)}" y="${y + top + ph + 20}" font-size="12.5" fill="${C.ink2}" text-anchor="middle">${esc(cat)}</text>`;
  });
  if (legend) {
    rows.forEach((row, ri) =>
      row.forEach((it) => {
        out += `<rect x="${it.x}" y="${y + 4 + ri * 20}" width="12" height="12" rx="3" fill="${it.color}"/><text x="${it.x + 18}" y="${y + 14 + ri * 20}" font-size="12.5" fill="${C.ink2}">${esc(it.name)}</text>`;
      }),
    );
    if (unit) out += `<text x="${x + w - 4}" y="${y + 14}" font-size="12" fill="${C.muted}" text-anchor="end">${esc(unit)}</text>`;
  }
  return out;
}

// Bars side by side per category, positive and negative values around a zero line.
export function groupedBars({ x, y, w, h, categories, series, unit = '', digits = 1 }) {
  const all = series.flatMap((s) => s.values).filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (!all.length) return '';
  const sc = niceScale(Math.min(0, ...all), Math.max(0, ...all), 5);
  const left = 54;
  const bottom = 30;
  const rows = legendRows(series.map((s, si) => ({ name: s.name, color: s.color || SERIES[si % SERIES.length] })), x + left, x + w - (unit ? 70 : 4));
  const top = rows.length * 20 + 12;
  const pw = w - left - 10;
  const ph = h - bottom - top;
  const yy = (v) => y + top + ph - ((v - sc.min) / (sc.max - sc.min)) * ph;
  let out = '';
  for (let v = sc.min; v <= sc.max + sc.step * 1e-6; v += sc.step) {
    const gy = yy(v);
    out += `<line x1="${x + left}" x2="${x + left + pw}" y1="${gy}" y2="${gy}" stroke="${Math.abs(v) < sc.step * 1e-6 ? C.ink2 : C.line}" stroke-width="${Math.abs(v) < sc.step * 1e-6 ? 1.4 : 1}"/><text x="${x + left - 8}" y="${gy + 4}" font-size="12" fill="${C.muted}" text-anchor="end">${fmtNum(v, 0)}</text>`;
  }
  const slot = pw / categories.length;
  const bw = Math.min(34, (slot * 0.8) / series.length - 4);
  const gw = series.length * (bw + 4) - 4;
  categories.forEach((cat, i) => {
    const gx = x + left + slot * i + (slot - gw) / 2;
    series.forEach((sr, si) => {
      const v = sr.values[i];
      if (v === null || v === undefined || Number.isNaN(v)) return;
      const bx = gx + si * (bw + 4);
      const ya = yy(0);
      const yb = yy(v);
      const by = Math.min(ya, yb);
      const bh = Math.max(1.5, Math.abs(yb - ya));
      const col = sr.color || SERIES[si % SERIES.length];
      out += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="3"><title>${esc(sr.name)} ${esc(cat)}: ${fmtNum(v, digits)} ${esc(unit)}</title></rect>`;
      out += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(v >= 0 ? by - 6 : by + bh + 14).toFixed(1)}" font-size="11.5" font-weight="700" fill="${col}" text-anchor="middle">${fmtNum(v, digits)}</text>`;
    });
    out += `<text x="${(x + left + slot * i + slot / 2).toFixed(1)}" y="${y + top + ph + 20}" font-size="12.5" fill="${C.ink2}" text-anchor="middle">${esc(cat)}</text>`;
  });
  rows.forEach((row, ri) =>
    row.forEach((it) => {
      out += `<rect x="${it.x}" y="${y + 4 + ri * 20}" width="12" height="12" rx="3" fill="${it.color}"/><text x="${it.x + 18}" y="${y + 14 + ri * 20}" font-size="12.5" fill="${C.ink2}">${esc(it.name)}</text>`;
    }),
  );
  if (unit) out += `<text x="${x + w - 4}" y="${y + 14}" font-size="12" fill="${C.muted}" text-anchor="end">${esc(unit)}</text>`;
  return out;
}

export function lineChart({ x, y, w, h, categories, series, unit = '', digits = 1, zero = true, legend = true, area = false }) {
  const all = series.flatMap((s) => s.values).filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (!all.length) return '';
  let min = zero ? Math.min(0, ...all) : Math.min(...all);
  let max = Math.max(...all);
  if (max === min) max = min + 1;
  const pad = (max - min) * 0.12;
  max += pad;
  if (min < 0) min -= pad;
  const left = 54;
  const bottom = 30;
  const top = legend ? 30 : 6;
  const pw = w - left - 14;
  const ph = h - bottom - top;
  const yy = (v) => y + top + ph - ((v - min) / (max - min)) * ph;
  const xx = (i) => x + left + (categories.length === 1 ? pw / 2 : (pw / (categories.length - 1)) * i);
  let out = '';
  for (let t = 0; t <= 4; t++) {
    const v = min + ((max - min) / 4) * t;
    const gy = yy(v);
    out += `<line x1="${x + left}" x2="${x + left + pw}" y1="${gy}" y2="${gy}" stroke="${Math.abs(v) < 1e-9 ? C.ink2 : C.line}"/><text x="${x + left - 8}" y="${gy + 4}" font-size="12" fill="${C.muted}" text-anchor="end">${fmtNum(v, digits)}</text>`;
  }
  categories.forEach((c, i) => {
    if (categories.length > 12 && i % 2) return;
    out += `<text x="${xx(i)}" y="${y + top + ph + 20}" font-size="12" fill="${C.ink2}" text-anchor="middle">${esc(c)}</text>`;
  });
  series.forEach((sr, si) => {
    const col = sr.color || SERIES[si % SERIES.length];
    const pts = sr.values.map((v, i) => (v === null || v === undefined || Number.isNaN(v) ? null : [xx(i), yy(v), v, i]));
    let d = '';
    let pen = false;
    pts.forEach((p) => {
      if (!p) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)} `;
      pen = true;
    });
    if (area) {
      const first = pts.find(Boolean);
      const last = [...pts].reverse().find(Boolean);
      if (first && last) out += `<path d="${d} L${last[0]} ${yy(Math.max(min, 0))} L${first[0]} ${yy(Math.max(min, 0))} Z" fill="${col}" opacity=".08"/>`;
    }
    out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    pts.forEach((p) => {
      if (!p) return;
      out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="#fff" stroke="${col}" stroke-width="2.5"><title>${esc(sr.name)} ${esc(categories[p[3]])}: ${fmtNum(p[2], digits)} ${esc(unit)}</title></circle>`;
      if (categories.length <= 10) out += `<text x="${p[0].toFixed(1)}" y="${(p[1] - 10).toFixed(1)}" font-size="11.5" font-weight="600" fill="${col}" text-anchor="middle">${fmtNum(p[2], digits)}</text>`;
    });
  });
  if (legend) {
    let lx = x + left;
    series.forEach((sr, si) => {
      out += `<rect x="${lx}" y="${y + 4}" width="18" height="4" rx="2" fill="${sr.color || SERIES[si % SERIES.length]}" transform="translate(0 4)"/><text x="${lx + 24}" y="${y + 14}" font-size="12.5" fill="${C.ink2}">${esc(sr.name)}</text>`;
      lx += 40 + sr.name.length * 7;
    });
    if (unit) out += `<text x="${x + w - 4}" y="${y + 14}" font-size="12" fill="${C.muted}" text-anchor="end">${esc(unit)}</text>`;
  }
  return out;
}

export function hbars({ x, y, w, items, unit = '', rowH = 34, labelW = 150, digits = 1, max: maxIn, fixed = false }) {
  const show = (v) => (fixed ? Number(v).toFixed(digits) : fmtNum(v, digits));
  const max = maxIn || niceMax(Math.max(1, ...items.map((i) => i.value || 0)) * 1.1);
  let out = '';
  items.forEach((it, i) => {
    const yy = y + i * rowH;
    const bw = ((it.value || 0) / max) * (w - labelW - 70);
    out += `<text x="${x + labelW - 10}" y="${yy + rowH / 2 + 4}" font-size="13" fill="${C.ink2}" text-anchor="end">${esc(it.label)}</text><rect x="${x + labelW}" y="${yy + 6}" width="${w - labelW - 70}" height="${rowH - 12}" rx="6" fill="${C.grey}"/>`;
    if (it.value !== null && it.value !== undefined) out += `<rect x="${x + labelW}" y="${yy + 6}" width="${Math.max(3, bw).toFixed(1)}" height="${rowH - 12}" rx="6" fill="${it.color || C.red}"><title>${esc(it.label)}: ${show(it.value)} ${esc(unit)}</title></rect><text x="${x + labelW + Math.max(3, bw) + 8}" y="${yy + rowH / 2 + 4}" font-size="13" font-weight="600" fill="${C.ink}">${show(it.value)}${esc(it.suffix || '')}</text>`;
    else out += `<text x="${x + labelW + 10}" y="${yy + rowH / 2 + 4}" font-size="12.5" fill="${C.muted2}">n/a</text>`;
  });
  return out;
}

export function donut({ cx, cy, r, inner = 0.62, items, centerTop = '', centerBottom = '' }) {
  const total = items.reduce((s, i) => s + (i.value || 0), 0) || 1;
  let a0 = -Math.PI / 2;
  let out = '';
  items.forEach((it, i) => {
    const frac = (it.value || 0) / total;
    if (frac <= 0) return;
    const a1 = a0 + frac * Math.PI * 2;
    const large = frac > 0.5 ? 1 : 0;
    const p = (a, rr) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    const [x0, y0] = p(a0, r);
    const [x1, y1] = p(a1 - 0.0001, r);
    const [x2, y2] = p(a1 - 0.0001, r * inner);
    const [x3, y3] = p(a0, r * inner);
    out += `<path d="M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r * inner} ${r * inner} 0 ${large} 0 ${x3} ${y3} Z" fill="${it.color || SERIES[i % SERIES.length]}" stroke="#fff" stroke-width="2"><title>${esc(it.label)}: ${fmtNum(it.value)} (${(frac * 100).toFixed(0)}%)</title></path>`;
    a0 = a1;
  });
  if (centerTop) out += `<text x="${cx}" y="${cy - 2}" font-size="28" font-weight="600" text-anchor="middle" fill="${C.ink}" font-family="${FONT_HEAD}">${esc(centerTop)}</text>`;
  if (centerBottom) out += `<text x="${cx}" y="${cy + 20}" font-size="12.5" text-anchor="middle" fill="${C.muted}">${esc(centerBottom)}</text>`;
  return out;
}

export function pill(x, y, text, { fill = C.redLightest, color = C.redDark, size = 12.5, padX = 10, h = 24, weight = 600, stroke = '' } = {}) {
  const w = Math.max(24, text.length * size * 0.58 + padX * 2);
  return { w, svg: `<rect x="${x}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="${h / 2}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ''}/><text x="${(x + w / 2).toFixed(1)}" y="${y + h / 2 + size * 0.35}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="middle">${esc(text)}</text>` };
}

export function card(x, y, w, h, { fill = '#fff', stroke = C.line, r = 14, shadow = true } = {}) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"${shadow ? ' filter="url(#sh)"' : ''}/>`;
}

export const SHADOW_DEFS = `<defs><filter id="sh" x="-5%" y="-5%" width="110%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#282c2e" flood-opacity=".12"/></filter></defs>`;

export function arrow(x1, y1, x2, y2, { color = C.muted2, width = 2, head = 8, dash = '' } = {}) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const hx = (a) => x2 - Math.cos(ang + a) * head;
  const hy = (a) => y2 - Math.sin(ang + a) * head;
  return `<line x1="${x1}" y1="${y1}" x2="${x2 - Math.cos(ang) * 2}" y2="${y2 - Math.sin(ang) * 2}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/><path d="M${x2} ${y2} L${hx(0.45)} ${hy(0.45)} L${hx(-0.45)} ${hy(-0.45)} Z" fill="${color}"/>`;
}
