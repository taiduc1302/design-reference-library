// The World of Peaches - HTML measure ports (VF-05).
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia), dax/*.dax.
// Each render function returns the markup the measure's RETURN string builds: inline styles, copy, icons and colour
// rules are kept character for character; the measure's <style> block lives in peaches-dashboard.css with its class
// names prefixed and scoped under .wopd. Inline <script> chart code is ported to pure string builders (same maths,
// same attribute order) and the hover behaviour is wired by mountPeachesDashboard. Every dynamic value is escaped.
import { fmt } from './peaches-data.mjs';

export function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// ================================================================ Page 1 - 002 - Overview Trend Chart
const TC = { primary: '#C96A3A', ink: '#3D2F28', sub: '#6B5D52', muted: '#737378', best: '#4A7A3B', worst: '#A8524B' };

/** Header of the trend chart (the HTML before the script). `t` = overviewTrend(). */
export function renderTrendHeader(t) {
  const c = TC;
  const legend = `<div style='display:flex;flex-direction:column;align-items:flex-end;gap:4px;margin-top:2px'><div style='display:flex;align-items:center;gap:4px'><svg width='9' height='9' viewBox='0 0 24 24' fill='none' stroke='${c.muted}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg><span style='font-size:8px;font-weight:500;letter-spacing:1.5px;text-transform:uppercase;color:${c.muted}'>Select the view</span></div><div style='margin-top:60px;display:flex;align-items:center;gap:8px'><span style='display:inline-flex;align-items:center;gap:3px'><span style='display:inline-block;width:2px;height:8px;border-radius:1px;background:${c.best}'></span><span style='font-size:7px;font-weight:500;color:${c.ink};letter-spacing:0.5px'>YoY gain</span></span><span style='display:inline-flex;align-items:center;gap:3px'><span style='display:inline-block;width:2px;height:8px;border-radius:1px;background:${c.worst}'></span><span style='font-size:7px;font-weight:500;color:${c.ink};letter-spacing:0.5px'>YoY drop</span></span></div></div>`;
  const up = t.growthUp;
  return `<div class='wt-hdr'>
  <div>
   <div style='display:inline-flex;align-items:center;gap:5px;background:rgba(201,106,58,0.1);padding:3px 10px;border-radius:999px;margin-bottom:4px'>
    <svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='${c.primary}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='4 16 8 12 14 18 20 8'/></svg>
    <span style='font-size:9px;font-weight:500;letter-spacing:2px;color:${c.primary}'>${esc(t.badge)}</span>
   </div>
   <div style='font-size:16px;font-weight:500;color:${c.ink}'>${esc(t.title)}</div>
   <div style='font-size:11px;font-weight:300;color:${c.sub};margin-top:1px'>${esc(t.subtitle)}</div>
   <div style='display:flex;align-items:center;gap:6px;margin-top:8px'>
    <div style='display:flex;align-items:center;gap:3px;background:${up ? 'rgba(74,122,59,0.1)' : 'rgba(168,82,75,0.1)'};padding:3px 8px;border-radius:20px'>
     <svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='${up ? c.best : c.worst}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='${up ? '18 15 12 9 6 15' : '6 9 12 15 18 9'}'/></svg>
     <span style='font-size:12px;font-weight:600;color:${up ? c.best : c.worst}'>${esc(t.growthPct)}</span>
    </div>
    <span style='font-size:11px;font-weight:300;color:${c.muted}'>${esc(t.fmtFrom)}</span>
    <svg width='12' height='10' viewBox='0 0 24 24' fill='none' stroke='${c.muted}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><line x1='5' y1='12' x2='19' y2='12'/><polyline points='14 7 19 12 14 17'/></svg>
    <span style='font-size:11px;font-weight:500;color:${c.sub}'>${esc(t.fmtTo)}</span>
    <span style='font-size:10px;font-weight:300;color:${c.muted}'>(${esc(t.yearRange)})</span>
   </div>
  </div>
  ${legend}
 </div>`;
}

/** fmtVal() of the measure's script. */
export function trendFmtVal(v, { isProd, isBal }) {
  const abs = Math.abs(v);
  if (isProd) { const m = abs / 1000; return m >= 10 ? Math.round(m) + 'M' : m.toFixed(1) + 'M'; }
  const prefix = isBal ? (v >= 0 ? '+$' : '-$') : '$';
  const b = abs / 1000000;
  if (b >= 1) return prefix + b.toFixed(1) + 'B';
  const m2 = abs / 1000;
  if (m2 >= 100) return prefix + Math.round(m2) + 'M';
  if (m2 >= 10) return prefix + Math.round(m2) + 'M';
  return prefix + m2.toFixed(1) + 'M';
}

function smoothPath(points) {
  if (points.length < 2) return '';
  let d = 'M' + points[0].x + ',' + points[0].y;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]; const p1 = points[i]; const p2 = points[i + 1]; const p3 = points[Math.min(points.length - 1, i + 2)];
    const tension = 0.35;
    const cp1x = p1.x + (p2.x - p0.x) * tension; const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension; const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += 'C' + cp1x + ',' + cp1y + ' ' + cp2x + ',' + cp2y + ' ' + p2.x + ',' + p2.y;
  }
  return d;
}

/** Width of a label in Jost, in px: advances per character as parts of the font size (rounded up; only used to thin labels in a narrow chart). */
const JOST_ADVANCE = { '.': 0.26, ',': 0.26, "'": 0.24, '-': 0.42, '+': 0.6, '$': 0.6, '%': 0.84, M: 0.9, B: 0.66, K: 0.66 };
const trendTextWidth = (text, size) => [...String(text)].reduce((w, ch) => w + (JOST_ADVANCE[ch] ?? 0.6) * size, 0);
/** The same for the semibold YoY labels (measured: digits up to 0.662, "+" 0.656, "%" 0.867). */
const JOST_SEMIBOLD = { '.': 0.32, '-': 0.42, '%': 0.87 };
const yoyTextWidth = (text) => [...text].reduce((w, ch) => w + (JOST_SEMIBOLD[ch] ?? 0.67) * 7, 0);

/**
 * The chart the measure's script draws into #chart (W x H = the chart element's offset size).
 * Returns { svg, points, meta } - points/meta drive the hover tooltip. Same element order and attribute values.
 */
export function buildTrendSvg(t, W, H, { idPrefix = 'wt' } = {}) {
  const vals = t.vals.map((v) => (Number.isNaN(v) ? undefined : v));
  const years = t.years;
  const isProd = t.isProd; const isBal = t.isBalance;
  const c = TC;
  const known = vals.filter((v) => v !== undefined);
  if (vals.length < 2 || !known.length) return { svg: '', points: [], meta: {} };
  const mx = Math.max.apply(null, known); const mn = Math.min.apply(null, known);
  const bestIdx = vals.indexOf(mx); const worstIdx = vals.indexOf(mn);
  const pad = { l: 48, r: 44, t: 45, b: 40 };
  const cw = W - pad.l - pad.r; const ch = H - pad.t - pad.b;
  const dataRange = mx - mn || 1; const dataPad = dataRange * 0.15;
  let dataMin = mn - dataPad; let dataMax = mx + dataPad;
  if (isBal) { dataMin = Math.min(dataMin, 0); dataMax = Math.max(dataMax, 0); }
  const xPos = (i) => pad.l + i * (cw / (vals.length - 1));
  const yPos = (v) => pad.t + ch - (((v - dataMin) / (dataMax - dataMin)) * ch);
  const fv = (v) => trendFmtVal(v, { isProd, isBal });
  const out = [];
  const tight = cw / (vals.length - 1) < 30; // narrower than the report draws it, see below
  // What a PEAK / LOW call-out covers: its pill, its caption and the dashed line down to the point.
  const callouts = [bestIdx, worstIdx].filter((i, k, all) => all.indexOf(i) === k).map((i) => ({ l: xPos(i) - 31, r: xPos(i) + 31, t: yPos(vals[i]) - 49, b: yPos(vals[i]) - 8 }));
  let zero = null; // where the 0 of the balance axis stands
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (let g = 0; g < 4; g++) {
    const gy = pad.t + (ch / 3) * g;
    out.push(`<line x1="${pad.l - 8}" x2="${W - pad.r + 8}" y1="${gy}" y2="${gy}" class="wt-grid"></line>`);
  }
  if (isBal) {
    const zeroY = yPos(0);
    if (zeroY > pad.t && zeroY < pad.t + ch) {
      out.push(`<line x1="${pad.l - 8}" x2="${W - pad.r + 8}" y1="${zeroY}" y2="${zeroY}" stroke="${c.primary}" stroke-width="0.8" stroke-dasharray="4,3" stroke-opacity="0.35"></line>`);
      zero = { l: pad.l - 18, r: pad.l - 11, t: zeroY - 4, b: zeroY + 4 };
      if (!tight || !callouts.some((c2) => hit(c2, zero))) out.push(`<text x="${pad.l - 12}" y="${zeroY + 3}" text-anchor="end" font-family="Jost,sans-serif" font-size="8px" fill="${c.primary}" fill-opacity="0.5">0</text>`);
    }
  }
  const pts = vals.map((v, i) => (v === undefined ? null : { x: xPos(i), y: yPos(v) }));
  // A year without a value (the measure's script stops there) is a gap: each run of known years has its own curve and area.
  const runs = [];
  pts.forEach((p, i) => { if (!p) return; if (i && pts[i - 1]) runs[runs.length - 1].push(p); else runs.push([p]); });
  const curve = (run) => (run.length > 1 ? smoothPath(run) : 'M' + run[0].x + ',' + run[0].y + 'h0');
  const curveD = runs.map(curve).join('');
  const areaD = runs.map((run) => curve(run) + 'L' + run[run.length - 1].x + ',' + (pad.t + ch) + 'L' + run[0].x + ',' + (pad.t + ch) + 'Z').join('');
  out.push(`<defs><linearGradient id="${idPrefix}-areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c.sub}" stop-opacity="0.08"></stop><stop offset="100%" stop-color="${c.sub}" stop-opacity="0.01"></stop></linearGradient></defs>`);
  out.push(`<path d="${areaD}" fill="url(#${idPrefix}-areaGrad)" class="wt-area"></path>`);
  const yoys = [];
  for (let j = 1; j < vals.length; j++) { const pv = vals[j - 1]; if (pv === undefined || vals[j] === undefined) continue; const yp = pv !== 0 ? ((vals[j] - pv) / Math.abs(pv) * 100) : 0; yoys.push({ i: j, pct: yp }); }
  yoys.sort((a, b) => b.pct - a.pct);
  const mks = yoys.length >= 4 ? yoys.slice(0, 2).concat(yoys.slice(-2)) : yoys;
  const usedIdx = { [bestIdx]: 1, [worstIdx]: 1 };
  const yoyMarks = {};
  const yoyText = (m) => (m.pct >= 0 ? '+' : '') + m.pct.toFixed(1) + '%';
  // The measure prints the change below the year, all on one line. Where two of them would touch, the later one covers the end of
  // the other or loses its sign: it goes one line lower (SOURCE.md D19), and is left out if there is no room either. The largest gain
  // and the largest drop choose first. Nothing moves while nothing touches, as at the report's own size with the author's data.
  const yoyLine = new Map();
  const lines = [[], []];
  for (const m of mks.filter((x) => !usedIdx[x.i]).map((x, k, all) => all[k % 2 ? all.length - (k + 1) / 2 : k / 2])) {
    const half = yoyTextWidth(yoyText(m)) / 2 + 1; const x = pts[m.i].x;
    const line = lines.findIndex((taken) => taken.every((p) => x + half <= p.l || x - half >= p.r));
    if (line >= 0) { lines[line].push({ l: x - half, r: x + half }); yoyLine.set(m.i, line); }
  }
  for (const m of mks) {
    if (usedIdx[m.i]) continue;
    const isUp = m.pct >= 0; const mc = isUp ? c.best : c.worst; const mx2 = pts[m.i].x; const by = pad.t + ch; const dy = pts[m.i].y;
    yoyMarks[m.i] = { up: isUp, pct: m.pct };
    out.push(`<line x1="${mx2}" x2="${mx2}" y1="${by}" y2="${dy - 18}" stroke="${mc}" stroke-width="1" stroke-opacity="0.2" stroke-linecap="round" stroke-dasharray="3,2"></line>`);
    if (yoyLine.has(m.i)) out.push(`<text x="${mx2}" y="${by + 29 + 8 * yoyLine.get(m.i)}" text-anchor="middle" font-family="Jost,sans-serif" font-size="7px" font-weight="600" fill="${mc}" fill-opacity="0.75">${yoyText(m)}</text>`);
  }
  out.push(`<path d="${curveD}" class="wt-line"></path>`);
  const isHiAt = (i) => i === bestIdx || (i === worstIdx && worstIdx !== bestIdx);
  // The measure draws at one size (566 px: 34 px from year to year) and labels every year and value. In a narrow chart
  // (the stacked layout) the step is smaller than a label and they ran into each other. Below 30 px a label is left out
  // when it would touch one that is already placed or a PEAK / LOW call-out; the tooltip still gives every year.
  const keepYear = new Set();
  const keepValue = new Set();
  if (tight) {
    const span = (x, text, size, gap) => ({ l: x - trendTextWidth(text, size) / 2 - gap, r: x + trendTextWidth(text, size) / 2 + gap });
    const byNeed = [...pts.keys()].sort((a, b) => Number(isHiAt(b)) - Number(isHiAt(a)) || b - a); // best and worst first, then from the latest year back
    const placedYears = [];
    for (const i of byNeed) {
      const box = { ...span(xPos(i), "'" + String(years[i]).slice(2), isHiAt(i) ? 12.4 : 12, 0.5), t: 0, b: 1 };
      if (placedYears.some((p) => hit(p, box))) continue;
      placedYears.push(box); keepYear.add(i);
    }
    const placed = zero ? [...callouts, zero] : [...callouts]; // the 0 of the axis would cover the sign of the first value
    for (const i of byNeed) {
      if (isHiAt(i) || !pts[i]) continue;
      const box = { ...span(pts[i].x, fv(vals[i]), 10, 1.5), t: pts[i].y - 21, b: pts[i].y - 9 };
      if (placed.some((p) => hit(p, box))) continue;
      placed.push(box); keepValue.add(i);
    }
  }
  for (let i = 0; i < pts.length; i++) {
    const isHi = isHiAt(i);
    if (!tight || keepYear.has(i)) out.push(`<text x="${xPos(i)}" y="${pad.t + ch + 18}" class="wt-yr${isHi ? ' wt-yr-hi' : ''}">${esc("'" + String(years[i]).slice(2))}</text>`);
    if (!isHi && pts[i] && (!tight || keepValue.has(i))) out.push(`<text x="${pts[i].x}" y="${pts[i].y - 12}" text-anchor="middle" font-family="Jost,sans-serif" font-size="10px" font-weight="400" fill="${c.muted}">${fv(vals[i])}</text>`);
  }
  const callout = (idx, color, label) => {
    const px = pts[idx].x; const py = pts[idx].y; const pillY = py - 38; const pillW = 58; const pillX = px - pillW / 2;
    return `<g class="wt-tip-box"><line x1="${px}" y1="${pillY + 20}" x2="${px}" y2="${py - 7}" stroke="${color}" stroke-width="0.8" stroke-dasharray="2,2" stroke-opacity="0.3"></line>` +
      `<text x="${px}" y="${Math.max(pillY - 4, 5.5)}" text-anchor="middle" fill="${color}" fill-opacity="0.6" font-family="Jost,sans-serif" font-size="7px" font-weight="500" letter-spacing="1.5">${label}</text>` +
      `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="20" rx="10" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="0.8" stroke-opacity="0.25"></rect>` +
      `<text x="${px}" y="${pillY + 13.5}" text-anchor="middle" fill="${color}" font-family="Jost,sans-serif" font-size="10.5px" font-weight="600">${fv(vals[idx])}</text>` +
      `<circle cx="${px}" cy="${py}" r="7" fill="none" stroke="${color}" stroke-width="1.5" class="wt-pulse"></circle>` +
      `<circle cx="${px}" cy="${py}" r="3" fill="${color}"></circle><circle cx="${px}" cy="${py}" r="1" fill="#FFF"></circle></g>`;
  };
  out.push(callout(bestIdx, c.best, 'PEAK'));
  if (worstIdx !== bestIdx) out.push(callout(worstIdx, c.worst, 'LOW'));
  for (let i = 0; i < pts.length; i++) {
    if (!pts[i]) continue;
    out.push(`<circle cx="${pts[i].x}" cy="${pts[i].y}" r="3.5" fill="${c.sub}" class="wt-hdot" data-i="${i}"></circle>`);
    out.push(`<circle cx="${pts[i].x}" cy="${pts[i].y}" r="16" fill="transparent" cursor="pointer" class="wt-hz" data-i="${i}"></circle>`);
  }
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${out.join('')}</svg>`;
  return { svg, points: pts, meta: { vals, years, bestIdx, worstIdx, yoyMarks, W, H, isProd, isBal } };
}

/** Tooltip HTML of the script's mouseenter handler (same markup and copy). */
export function trendTooltip(meta, idx) {
  const { vals, years, bestIdx, worstIdx, yoyMarks, isProd, isBal } = meta;
  const c = TC; const q = "'";
  const fv = (v) => trendFmtVal(v, { isProd, isBal });
  const v = vals[idx];
  if (v === undefined) return '<div class=wt-ht-val>No data <span style=' + q + 'font-size:9px;font-weight:300;color:' + c.muted + q + '>(' + q + String(years[idx]).slice(2) + ')</span></div>';
  let html = '<div class=wt-ht-val>' + fv(v) + ' <span style=' + q + 'font-size:9px;font-weight:300;color:' + c.muted + q + '>(' + q + String(years[idx]).slice(2) + ')</span></div>';
  if (idx > 0 && vals[idx - 1] !== undefined) {
    const prev = vals[idx - 1]; const diff = v - prev; const up = diff >= 0;
    let pct = prev !== 0 ? (Math.abs(diff / prev * 100)).toFixed(1) + '%' : 'n/a';
    if (isBal) { const absDiff = Math.abs(diff); const b3 = absDiff / 1000000; const m3 = absDiff / 1000; pct = b3 >= 1 ? (diff >= 0 ? '+$' : '-$') + b3.toFixed(1) + 'B' : (diff >= 0 ? '+$' : '-$') + (m3 >= 10 ? Math.round(m3) : m3.toFixed(1)) + 'M'; }
    const ac = up ? c.best : c.worst;
    const as2 = '<svg class=wt-ht-arrow viewBox=' + q + '0 0 24 24' + q + ' fill=' + q + 'none' + q + ' stroke=' + q + ac + q + ' stroke-width=' + q + '2.5' + q + ' stroke-linecap=' + q + 'round' + q + ' stroke-linejoin=' + q + 'round' + q + '><polyline points=' + q + (up ? '18 15 12 9 6 15' : '6 9 12 15 18 9') + q + '/></svg>';
    html += '<div class=wt-ht-row>' + as2 + '<span style=' + q + 'font-size:10px;font-weight:500;color:' + ac + q + '>' + pct + '</span><span class=wt-ht-prev>vs ' + fv(prev) + ' (' + q + String(years[idx - 1]).slice(2) + ')</span></div>';
  }
  if (idx === bestIdx) html += '<div class=wt-ht-badge style=' + q + 'background:rgba(74,122,59,0.12);color:' + c.best + q + '>PEAK VALUE</div>';
  else if (idx === worstIdx && worstIdx !== bestIdx) html += '<div class=wt-ht-badge style=' + q + 'background:rgba(168,82,75,0.12);color:' + c.worst + q + '>LOWEST VALUE</div>';
  else if (yoyMarks[idx]) { const ym = yoyMarks[idx]; html += '<div class=wt-ht-badge style=' + q + 'background:' + (ym.up ? 'rgba(74,122,59,0.12)' : 'rgba(168,82,75,0.12)') + ';color:' + (ym.up ? c.best : c.worst) + q + '>' + (ym.up ? 'HIGHEST YOY GAIN' : 'LARGEST YOY DROP') + '</div>'; }
  return html;
}

/** Whole visual: header + chart host. The chart is drawn at `chartSize` (re-drawn at mount from the real size). */
export function renderTrendChart(t, { chartSize = { w: 566, h: 191 }, idPrefix = 'wt' } = {}) {
  const { svg } = buildTrendSvg(t, chartSize.w, chartSize.h, { idPrefix });
  const label = `${t.title}: ${t.subtitle}. ${t.growthPct} from ${t.fmtFrom} to ${t.fmtTo} (${t.yearRange}).`;
  return `<div class='wt-tc'>
 ${renderTrendHeader(t)}
 <div class='wt-chart' tabindex='0' role='img' aria-label='${esc(label)}' data-chart='trend' data-w='${chartSize.w}' data-h='${chartSize.h}'><div class='wt-hovertip' aria-live='polite'></div>${svg}</div>
</div>`;
}

// ================================================================ Page 1 - 003 - Continental Share
/** `s` = continentalShare(). */
export function renderContinentalShare(s) {
  const ticks = 60;
  const clr = { c1: '#C96A3A', c2: '#D4892A', other: '#D5CEC7' };
  const tick1 = Math.round(Math.abs(s.c1Pct / 100 * ticks)) * Math.sign(s.c1Pct / 100 * ticks || 1);
  const tick2 = Math.round(Math.abs(s.c2Pct / 100 * ticks)) * Math.sign(s.c2Pct / 100 * ticks || 1);
  const line = (i, cls) => {
    const angle = i * (360 / ticks) - 90; const rad = angle * Math.PI / 180;
    const x1 = 80 + 55 * Math.cos(rad); const y1 = 80 + 55 * Math.sin(rad); const x2 = 80 + 66 * Math.cos(rad); const y2 = 80 + 66 * Math.sin(rad);
    return cls ? `<line class='t' style='animation-delay:${fmt(i * 15, '0')}ms' x1='${fmt(x1, '0.0')}' y1='${fmt(y1, '0.0')}' x2='${fmt(x2, '0.0')}' y2='${fmt(y2, '0.0')}'/>`
      : `<line x1='${fmt(x1, '0.0')}' y1='${fmt(y1, '0.0')}' x2='${fmt(x2, '0.0')}' y2='${fmt(y2, '0.0')}'/>`;
  };
  const range = (pred, cls) => Array.from({ length: ticks }, (_, i) => i).filter(pred).map((i) => line(i, cls)).join('');
  const ring = `<svg viewBox='0 0 160 160' style='width:100%;max-width:100px;' aria-hidden='true' focusable='false'>` +
    `<g stroke='rgba(255,255,255,0.12)' stroke-width='2.5' stroke-linecap='round'>${range(() => true, false)}</g>` +
    `<g stroke='${clr.c1}' stroke-width='3.5' stroke-linecap='round'>${range((i) => i < tick1, true)}</g>` +
    `<g stroke='${clr.c2}' stroke-width='3.5' stroke-linecap='round'>${range((i) => i >= tick1 && i < tick1 + tick2, true)}</g>` +
    `<g stroke='${clr.other}' stroke-width='3' stroke-linecap='round'>${range((i) => i >= tick1 + tick2, true)}</g>` +
    `<text x='80' y='76' text-anchor='middle' dominant-baseline='middle' font-family='Jost,system-ui' font-size='26' font-weight='300' fill='rgba(255,255,255,0.9)'>${fmt(s.c1Pct, '0')}%</text>` +
    `<text x='80' y='96' text-anchor='middle' dominant-baseline='middle' font-family='Jost,system-ui' font-size='11' font-weight='500' fill='rgba(255,255,255,0.5)' letter-spacing='2.5'>${esc(String(s.c1Name).toUpperCase())}</text></svg>`;
  const title = s.hasCountry ? 'COUNTRY SHARE' : ({ Production: 'REGIONAL SHARE', 'Export Value': 'EXPORT SHARE', 'Import Value': 'IMPORT SHARE', 'Trade Balance': 'BALANCE SHARE' })[s.metric] ?? 'CONTINENTAL SHARE';
  const metricLabel = ({ Production: 'production', 'Export Value': 'exports', 'Import Value': 'imports', 'Trade Balance': 'trade balance' })[s.metric] ?? 'output';
  const subtitle = s.hasCountry ? `${s.c1Name}'s share of global ${metricLabel}`
    : ({ Production: 'Output distribution by continent & country', 'Export Value': 'Export value by continent & country', 'Import Value': 'Import value by continent & country', 'Trade Balance': 'Net balance by continent & country' })[s.metric] ?? '';
  const n = (v) => fmt(v, '0'); // `& _C1Pct &` prints the number as text
  return `<div class='ws-root' style='font-family:Jost,system-ui,sans-serif;overflow:hidden;height:100%;width:100%;'>` +
    `<div style='background:transparent;height:100%;'>` +
    `<div style='padding:20px 24px;display:flex;flex-direction:column;height:100%;box-sizing:border-box;'>` +
    `<div style='display:flex;align-items:flex-start;gap:16px;'>` +
    `<div style='flex:1;padding-top:2px;'>` +
    `<div style='font-size:10px;font-weight:500;color:rgba(255,255,255,0.6);letter-spacing:2.5px;'>${title}</div>` +
    `<div style='font-size:11px;font-weight:300;color:rgba(255,255,255,0.45);margin-top:4px;line-height:1.4;'>${esc(subtitle)}</div>` +
    `<div style='margin-top:10px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;'>` +
    `<div style='display:flex;align-items:center;gap:4px;'><div style='width:10px;height:3px;border-radius:2px;background:${clr.c1};'></div><span style='font-size:10px;font-weight:500;color:rgba(255,255,255,0.85);'>${esc(s.c1Name)} ${n(s.c1Pct)}%</span></div>` +
    `<div style='display:flex;align-items:center;gap:4px;'><div style='width:10px;height:3px;border-radius:2px;background:${s.hasCountry ? 'rgba(255,255,255,0.25)' : clr.c2};'></div><span style='font-size:10px;font-weight:${s.hasCountry ? '400' : '500'};color:rgba(255,255,255,${s.hasCountry ? '0.45' : '0.85'});'>${esc(s.c2Name)} ${n(s.c2Pct)}%</span></div>` +
    (s.restPct > 0 ? `<div style='display:flex;align-items:center;gap:4px;'><div style='width:10px;height:3px;border-radius:2px;background:rgba(255,255,255,0.25);'></div><span style='font-size:10px;font-weight:400;color:rgba(255,255,255,0.45);'>Others ${n(s.restPct)}%</span></div>` : '') +
    `</div></div><div style='flex-shrink:0;'>${ring}</div></div></div></div></div>`;
}
