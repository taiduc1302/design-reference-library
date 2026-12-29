/**
 * Style "peaches" — the two charts of the Peaches report port (components/fidelity/peaches-dashboard/) for any data:
 *   line chart   the Overview trend chart (peaches-measures.mjs buildTrendSvg): one soft line over a faint area, every
 *                value printed, the highest and lowest point called out, the largest rises and falls marked
 *   bar chart    the Trade page's share bars (peaches-page-trade.mjs renderTradeBars): two series, each row shows how
 *                the two parts split 100 %
 * The arithmetic, element order and attribute values below are the port's, so the source page's data gives the port's
 * markup (examples/equivalence.mjs); the stylesheet is the port's own (peaches-dashboard.css, scoped under .wopd).
 *
 * Additions the source does not have: labels of your own (not only years), a number format, label thinning when the
 * points are dense, a single point, an empty state, rows without data, a text alternative, keyboard access (core.mjs).
 */
import { fixedDigits, roundHalfAway } from '../../fidelity/peaches-kpi-row/rounding.mjs';
import { esc, r2, fail, sizeOption, numberFormat, describeSeries, srTable, shell, truncate, markId, sealIds, measureOption, colorsOption, oneOf, labelChars, highlightOption } from './core.mjs';

const LINE = 'renderLineChart';
const BAR = 'renderBarChart';
/** Colours of the trend chart (the measure's _C* variables). */
const TC = { primary: '#C96A3A', ink: '#3D2F28', sub: '#6B5D52', muted: '#737378', best: '#4A7A3B', worst: '#A8524B' };
const JOST = "Jost, system-ui, sans-serif";

/** The measure's curve: cubic segments with a tension of 0.35 on the neighbouring points. */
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

/** Indexes to label so that neighbours keep `need` px between their centres; `keep` are placed first. */
function thin(n, spacing, need, keep = []) {
  const gap = Math.max(1, Math.ceil(need / Math.max(spacing, 0.01)));
  if (gap === 1) return new Set(Array.from({ length: n }, (_, i) => i));
  const out = [...keep];
  for (let i = 0; i < n; i += gap) if (!out.some((k) => Math.abs(k - i) < gap)) out.push(i);
  return new Set(out);
}

// ------------------------------------------------------------------ line chart (trend)
export function peachesLine(norm, o, env) {
  const { width: W, height: H } = sizeOption(LINE, o, env, { width: 566, height: 191 }, { width: 240, height: 150 });
  const fmt = numberFormat(LINE, o, { decimals: 1 });
  const title = o.title ?? norm.series[0]?.name ?? 'Line chart';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const measure = measureOption(LINE, o, env);
  const colors = colorsOption(LINE, o.colors, ['line', 'high', 'low', 'accent']);
  const c = { ...TC, sub: colors.line ?? TC.sub, best: colors.high ?? TC.best, worst: colors.low ?? TC.worst, primary: colors.accent ?? TC.primary };
  const axis = oneOf(LINE, 'axis', o.axis, ['data', 'zero'], 'data');
  for (const key of ['callouts', 'changeMarks', 'header']) if (o[key] !== undefined && typeof o[key] !== 'boolean' && !(key === 'callouts' && o[key] && typeof o[key] === 'object')) fail(LINE, `options.${key} must be true or false${key === 'callouts' ? ' or { high, low } with the two captions' : ''}, got ${JSON.stringify(o[key])}`);
  const captions = { high: 'PEAK', low: 'LOW', ...(typeof o.callouts === 'object' ? o.callouts : {}) };
  const words = o.changeLabels ?? ['Rise', 'Fall'];
  if (!Array.isArray(words) || words.length !== 2 || words.some((w) => typeof w !== 'string')) fail(LINE, `options.changeLabels must be two captions such as ["Rise", "Fall"], got ${JSON.stringify(o.changeLabels)}`);
  const maxChars = labelChars(LINE, o, 12);
  const subtitle = o.subtitle ?? '';
  const vals = norm.empty ? [] : norm.series[0].values.map((v) => (v === null ? undefined : v));
  const known = vals.filter((v) => v !== undefined);
  const still = env?.repaint ? " data-kc-still='true'" : '';
  // The header: the port's badge pill, title and subtitle (the growth summary and view hint of the source page are page copy)
  // and, as there, a key for the change marks on the right; the port's sheet hides that key in a container of 520 px or less.
  const changeLegend = (o.changeMarks ?? true) && known.length > 2
    ? `<div><div style='display:flex;align-items:center;gap:8px;margin-top:6px'>${[['best', words[0]], ['worst', words[1]]].map(([k, word]) => `<span style='display:inline-flex;align-items:center;gap:3px'><span style='display:inline-block;width:2px;height:8px;border-radius:1px;background:${c[k]}'></span><span style='font-size:7px;font-weight:500;color:${c.ink};letter-spacing:0.5px'>${esc(word)}</span></span>`).join('')}</div></div>` : '<div></div>';
  const header = (o.header ?? o.title !== undefined) ? `<div class='wt-hdr'><div>${o.badge !== undefined && o.badge !== null ? `<div style='display:inline-flex;align-items:center;gap:5px;background:rgba(201,106,58,0.1);padding:3px 10px;border-radius:999px;margin-bottom:4px'><span style='font-size:9px;font-weight:500;letter-spacing:2px;color:${c.primary}'>${esc(o.badge)}</span></div>` : ''}` +
    `<div style='font-size:16px;font-weight:500;color:${c.ink}'>${esc(title)}</div>${subtitle ? `<div style='font-size:11px;font-weight:300;color:${TC.sub};margin-top:1px'>${esc(subtitle)}</div>` : ''}</div>${changeLegend}</div>` : '';
  const frame = (svg) => `<div class='wt-tc'>${header}<div class='wt-chart' style='width:${W}px;aspect-ratio:${W} / ${H}'${still}>${svg}</div></div>`;
  const done = (svg, points = []) => {
    const canvas = frame(svg);
    return { html: shell({ chart: 'line', style: 'peaches', rootClass: 'wopd', title, canvas, table, env, interactive: points.length > 0, attrs: known.length ? '' : " data-empty='true'" }), canvas, width: W, height: H, points, hit: 'x' };
  };
  const open = (label, desc) => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">${desc ? `<desc>${esc(desc)}</desc>` : ''}`;
  if (!known.length) return done(open(`${title}: no data`) + `<text x="${W / 2}" y="${H / 2}" class="wt-yr">${esc(o.emptyText ?? 'No data')}</text></svg>`);

  const id = markId(LINE, o, env, ['peaches-line', W, H, norm.categories, vals]);
  const n = vals.length;
  const mx = Math.max.apply(null, known); const mn = Math.min.apply(null, known);
  const bestIdx = vals.indexOf(mx); const worstIdx = vals.indexOf(mn);
  const pad = { l: 48, r: 44, t: 45, b: 40 };
  const cw = W - pad.l - pad.r; const ch = H - pad.t - pad.b;
  const dataRange = mx - mn || 1; const dataPad = dataRange * 0.15;
  let dataMin = mn - dataPad; let dataMax = mx + dataPad;
  if (!(dataMax > dataMin)) { dataMin = mn - Math.abs(mn) * 0.15; dataMax = mx + Math.abs(mx) * 0.15; } // equal values too large for "± 0.15" to change them
  if (axis === 'zero') { dataMin = Math.min(dataMin, 0); dataMax = Math.max(dataMax, 0); }
  const xPos = (i) => (n > 1 ? pad.l + i * (cw / (n - 1)) : pad.l + cw / 2);
  const yPos = (v) => pad.t + ch - (((v - dataMin) / (dataMax - dataMin)) * ch);
  const single = known.length === 1;
  const callouts = (o.callouts ?? true) !== false && !single;
  const out = [];
  for (let g = 0; g < 4; g++) {
    const gy = pad.t + (ch / 3) * g;
    out.push(`<line x1="${pad.l - 8}" x2="${W - pad.r + 8}" y1="${gy}" y2="${gy}" class="wt-grid"></line>`);
  }
  if (axis === 'zero') {
    const zeroY = yPos(0);
    if (zeroY > pad.t && zeroY < pad.t + ch) {
      out.push(`<line x1="${pad.l - 8}" x2="${W - pad.r + 8}" y1="${zeroY}" y2="${zeroY}" stroke="${c.primary}" stroke-width="0.8" stroke-dasharray="4,3" stroke-opacity="0.35"></line>`);
      out.push(`<text x="${pad.l - 12}" y="${zeroY + 3}" text-anchor="end" font-family="Jost,sans-serif" font-size="8px" fill="${c.primary}" fill-opacity="0.5">0</text>`);
    }
  }
  const pts = vals.map((v, i) => (v === undefined ? null : { x: xPos(i), y: yPos(v) }));
  // A missing value is a gap: each run of known values has its own curve and area.
  const runs = [];
  pts.forEach((p, i) => { if (!p) return; if (i && pts[i - 1]) runs[runs.length - 1].push(p); else runs.push([p]); });
  const curve = (run) => (run.length > 1 ? smoothPath(run) : 'M' + run[0].x + ',' + run[0].y + 'h0');
  const curveD = runs.map(curve).join('');
  const areaD = runs.map((run) => curve(run) + 'L' + run[run.length - 1].x + ',' + (pad.t + ch) + 'L' + run[0].x + ',' + (pad.t + ch) + 'Z').join('');
  out.push(`<defs><linearGradient id="${id}-areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c.sub}" stop-opacity="0.08"></stop><stop offset="100%" stop-color="${c.sub}" stop-opacity="0.01"></stop></linearGradient></defs>`);
  out.push(`<path d="${areaD}" fill="url(#${id}-areaGrad)" class="wt-area"></path>`);
  // Change on the previous point, in per cent of it: the two largest rises and the two largest falls are marked.
  // A change from 0 has no percentage: it is not ranked, and its tooltip row gives the difference (the port counts it as 0 %).
  const changes = [];
  for (let j = 1; j < n; j++) { const pv = vals[j - 1]; if (pv === undefined || vals[j] === undefined) continue; changes.push({ i: j, diff: vals[j] - pv, pct: pv !== 0 ? ((vals[j] - pv) / Math.abs(pv) * 100) : vals[j] === 0 ? 0 : null }); }
  const ranked = changes.filter((x) => x.pct !== null).sort((a, b) => b.pct - a.pct);
  const mks = (o.changeMarks ?? true) === false ? [] : ranked.length >= 4 ? ranked.slice(0, 2).concat(ranked.slice(-2)) : ranked;
  const dec = numberFormat(LINE, { locale: o.locale, decimal: o.decimal }, { decimals: 1 })(0.5)[1];
  const pctText = (pct) => (pct >= 0 ? '+' : '-') + fixedDigits(pct, 1).replace('.', dec) + '%';
  const signed = (diff) => { const s = fmt(diff); return diff > 0 && !s.startsWith('+') ? `+${s}` : s; };
  const usedIdx = callouts ? { [bestIdx]: 1, [worstIdx]: 1 } : {};
  const marks = {};
  for (const m of mks) {
    if (usedIdx[m.i]) continue;
    const isUp = m.pct >= 0; const mc = isUp ? c.best : c.worst; const mx2 = pts[m.i].x; const by = pad.t + ch; const dy = pts[m.i].y;
    marks[m.i] = { up: isUp, pct: m.pct };
    out.push(`<line x1="${mx2}" x2="${mx2}" y1="${by}" y2="${dy - 18}" stroke="${mc}" stroke-width="1" stroke-opacity="0.2" stroke-linecap="round" stroke-dasharray="3,2"></line>`);
    out.push(`<text x="${mx2}" y="${by + 29}" text-anchor="middle" font-family="Jost,sans-serif" font-size="7px" font-weight="600" fill="${mc}" fill-opacity="0.75">${pctText(m.pct)}</text>`);
  }
  out.push(`<path d="${curveD}" class="wt-line"></path>`);
  // Labels: every category and every value while they fit between the points; otherwise every k-th, the call-outs first.
  const isHi = (i) => callouts && (i === bestIdx || (i === worstIdx && worstIdx !== bestIdx));
  const spacing = n > 1 ? cw / (n - 1) : cw;
  const shown = norm.labels.map((l) => truncate(l, maxChars));
  const hi = callouts ? [...new Set([bestIdx, worstIdx])] : [];
  const catAt = thin(n, spacing, Math.max(...shown.map((l) => measure(l, `400 12px ${JOST}`))) + 4, hi);
  // value labels follow the curve, so neighbours rarely sit on one line: they are thinned only when they would overlap by a quarter
  const valAt = thin(n, spacing, Math.max(...known.map((v) => measure(fmt(v), `400 10px ${JOST}`))) / 1.25, hi);
  for (let i = 0; i < n; i++) {
    if (catAt.has(i)) out.push(`<text x="${xPos(i)}" y="${pad.t + ch + 18}" class="wt-yr${isHi(i) ? ' wt-yr-hi' : ''}">${esc(shown[i])}${shown[i] !== norm.labels[i] ? `<title>${esc(norm.labels[i])}</title>` : ''}</text>`);
    if (!isHi(i) && pts[i] && valAt.has(i)) out.push(`<text x="${pts[i].x}" y="${pts[i].y - 12}" text-anchor="middle" font-family="Jost,sans-serif" font-size="10px" font-weight="400" fill="${c.muted}">${esc(fmt(vals[i]))}</text>`);
  }
  const callout = (idx, color, label) => {
    const px = pts[idx].x; const py = pts[idx].y; const pillY = py - 38;
    const pillW = Math.max(58, Math.ceil(measure(fmt(vals[idx]), `600 10.5px ${JOST}`) + 16)); const pillX = px - pillW / 2;
    return `<g class="wt-tip-box"><line x1="${px}" y1="${pillY + 20}" x2="${px}" y2="${py - 7}" stroke="${color}" stroke-width="0.8" stroke-dasharray="2,2" stroke-opacity="0.3"></line>` +
      `<text x="${px}" y="${pillY - 4}" text-anchor="middle" fill="${color}" fill-opacity="0.6" font-family="Jost,sans-serif" font-size="7px" font-weight="500" letter-spacing="1.5">${esc(label)}</text>` +
      `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="20" rx="10" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="0.8" stroke-opacity="0.25"></rect>` +
      `<text x="${px}" y="${pillY + 13.5}" text-anchor="middle" fill="${color}" font-family="Jost,sans-serif" font-size="10.5px" font-weight="600">${esc(fmt(vals[idx]))}</text>` +
      `<circle cx="${px}" cy="${py}" r="7" fill="none" stroke="${color}" stroke-width="1.5" class="wt-pulse"></circle>` +
      `<circle cx="${px}" cy="${py}" r="3" fill="${color}"></circle><circle cx="${px}" cy="${py}" r="1" fill="#FFF"></circle></g>`;
  };
  if (callouts) {
    out.push(callout(bestIdx, c.best, captions.high));
    if (worstIdx !== bestIdx) out.push(callout(worstIdx, c.worst, captions.low));
  } else {
    // without call-outs (one value, or switched off) a value alone between gaps would be invisible: it gets a dot
    for (const run of runs) if (run.length === 1) out.push(`<circle cx="${run[0].x}" cy="${run[0].y}" r="3" fill="${c.sub}"></circle>`);
  }
  for (let i = 0; i < n; i++) {
    if (!pts[i]) continue;
    out.push(`<circle cx="${pts[i].x}" cy="${pts[i].y}" r="3.5" fill="${c.sub}" class="wt-hdot" data-i="${i}"></circle>`);
    out.push(`<circle cx="${pts[i].x}" cy="${pts[i].y}" r="16" fill="transparent" cursor="pointer" class="wt-hz" data-i="${i}"></circle>`);
  }
  const svg = sealIds(LINE, open(title, o.description ?? describeSeries(norm, fmt)) + out.join('') + '</svg>');
  const points = norm.labels.map((label, i) => {
    if (!pts[i]) return null;
    const change = changes.find((x) => x.i === i);
    return { index: i, x: pts[i].x, y: pts[i].y, title: label, rows: [{ name: norm.series[0].name, value: fmt(vals[i]), color: i === bestIdx && callouts ? c.best : i === worstIdx && callouts ? c.worst : c.sub },
      ...(change ? [{ name: `on ${norm.labels[i - 1]}`, value: change.pct === null ? signed(change.diff) : pctText(change.pct), color: change.diff >= 0 ? c.best : c.worst }] : [])] };
  }).filter(Boolean);
  return done(svg, points);
}

// ------------------------------------------------------------------ bar chart (share bars)
const CHEVRON = "<svg width='9' height='9' viewBox='0 0 24 24' fill='none' stroke='#98989D' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>";

export function peachesBars(norm, o, env) {
  const orientation = o.orientation ?? 'horizontal';
  if (orientation !== 'horizontal') fail(BAR, `the "peaches" style draws horizontal share bars only (its source has no column chart): leave options.orientation out or use "horizontal", got ${JSON.stringify(orientation)}. Style "city" draws columns`);
  if (!norm.empty && norm.series.length !== 2) fail(BAR, `the "peaches" style draws share bars: data.series must hold exactly two series, the two parts of each row (for example "Online" and "Counter"), got ${norm.series.length}`);
  const [a, b] = norm.series;
  const title = o.title ?? (norm.empty ? 'Share bars' : `${a.name} and ${b.name}`);
  const fmt = numberFormat(BAR, o, { decimals: 0 });
  const table = o.table ? srTable(norm, fmt, title) : '';
  const measure = measureOption(BAR, o, env);
  const colors = colorsOption(BAR, o.colors, ['first', 'second']);
  let rows = norm.empty ? [] : norm.labels.map((label, i) => {
    const x = a.values[i]; const y = b.values[i];
    for (const [s, v] of [[a, x], [b, y]]) if (v !== null && v < 0) fail(BAR, `data.series "${s.name}" has a negative value (${v}) for "${label}": share bars need parts of a whole, 0 or more`);
    // a row without both parts, or with nothing to split, keeps its place and an empty track
    if (x === null || y === null || x + y <= 0) return { label, i, none: true };
    const share = x / (x + y) * 100;
    const first = roundHalfAway(share, 0);
    return { label, i, x, y, share, first, second: 100 - first };
  });
  const header = o.title !== undefined || o.subtitle !== undefined || o.hint !== undefined;
  const { width: W, height: H } = sizeOption(BAR, o, env, { width: 469, height: Math.max(120, (header ? 70 : 12) + rows.length * 32 + 44) }, { width: 200, height: 80 });
  const boxed = (figure, points = []) => {
    const canvas = `<div class='kc-box' style='height:${r2(H)}px' role='img' aria-label='${esc(rows.some((r) => !r.none) ? `${title}. ${o.description ?? description()}` : `${title}: no data`)}'>${figure}</div>`;
    return { html: shell({ chart: 'bar', style: 'peaches', rootClass: 'wopd', title, canvas, table, env, interactive: points.length > 0, attrs: ` data-kc-orientation='horizontal'${rows.some((r) => !r.none) ? '' : " data-empty='true'"}` }), canvas, width: W, height: H, points };
  };
  const description = () => (rows.map((r) => `${r.label}: ${r.none ? 'no data' : `${a.name} ${r.first}%, ${b.name} ${r.second}%`}`).join('; ') + '.');
  if (!rows.some((r) => !r.none)) return boxed(`<div class='wtb-chart'><div class='wtb-body'><div class='wtb-label' style='width:auto;text-align:center'>${esc(o.emptyText ?? 'No data')}</div></div></div>`);
  // options.focusSeries: the series the chart is about keeps its colour and its percentages; the other one is dimmed.
  let focus = null;
  if (o.focusSeries !== undefined && o.focusSeries !== null) {
    focus = o.focusSeries === a.name ? 'first' : o.focusSeries === b.name ? 'second' : null;
    if (!focus) fail(BAR, `options.focusSeries must be the name of one of the two series ("${a.name}" or "${b.name}"), got ${JSON.stringify(o.focusSeries)}`);
  }
  // options.sort: by the share of the part in focus (without focusSeries the first one); rows without data stay last.
  if (o.sort === 'desc' || o.sort === 'asc') {
    const by = (r) => (focus === 'second' ? 100 - r.share : r.share);
    rows = [...rows].sort((p, q) => !!p.none - !!q.none || (p.none ? 0 : o.sort === 'asc' ? by(p) - by(q) : by(q) - by(p)) || p.label.localeCompare(q.label));
  } else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(BAR, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  const accent = colors.first ?? '#C96A3A';
  const second = colors.second ?? '#D4A86A';
  // The part that is not in focus is a tint of the focused colour (the port's two rgba() values; your own colour at that opacity).
  const firstColor = focus === 'second' ? (colors.second ? `${second};opacity:0.25` : 'rgba(212,168,106,0.25)') : accent;
  const secondColor = focus === 'first' ? (colors.first ? `${accent};opacity:0.22` : 'rgba(201,106,58,0.22)') : second;
  const firstLbl = focus === 'second' ? '#98989D' : accent;
  const secondLbl = focus === 'first' ? '#98989D' : colors.second ?? '#B8883A';
  const marked = highlightOption(BAR, o.highlight, norm.labels);
  // Label column: the port's 54 px; wider (up to 40 % of the chart) when a name needs it, then with an ellipsis.
  const need = Math.ceil(Math.max(...rows.map((r) => measure(r.label, `400 10px ${JOST}`) + 2)));
  const labelWidth = need > 54 ? Math.min(need, Math.round(W * 0.4)) : 54;
  const bars = rows.map((r, k) => {
    const op = marked !== null && marked !== r.label ? '0.35' : '1';
    if (r.none) return `<div class='wtb-row' style='opacity:${op}' data-kc-i='${k}'><div class='wtb-label' title='${esc(r.label)}'>${esc(r.label)}</div><div class='wtb-track' data-kc-none='true'></div></div>`;
    return `<div class='wtb-row' style='opacity:${op}' data-kc-i='${k}'><div class='wtb-label'>${esc(r.label)}</div><div class='wtb-track'>` +
      `<div class='wtb-seg wtb-exp' style='width:${r.first}%;background:${firstColor}'><span class='wtb-pct'>${focus === 'second' ? '' : r.first + '%'}</span></div>` +
      `<div class='wtb-seg wtb-imp' style='width:${r.second}%;background:${secondColor}'><span class='wtb-pct'>${focus === 'first' ? '' : r.second + '%'}</span></div>` +
      `</div></div>`;
  }).join('');
  const head = header ? `
    <div class='wtb-hdr'>
        <div class='wtb-hdr-left'>
            <div class='wtb-hdr-bar'></div>
            <div class='wtb-hdr-title'>${esc(o.title ?? '')}</div>
            <div class='wtb-hdr-sub'>${esc(o.subtitle ?? '')}</div>
        </div>${o.hint !== undefined && o.hint !== null ? `
        <div class='wtb-hdr-right'>
            ${CHEVRON}
            <span>${esc(o.hint)}</span>
        </div>` : ''}
    </div>` : '';
  const still = env?.repaint ? " data-kc-still='true'" : '';
  const figure = `<div class='wtb-chart'${still}>${head}
    <div class='wtb-body'${labelWidth !== 54 ? ` style='--kc-label:${labelWidth}px'` : ''}>
${bars}
    </div>
    <div class='wtb-legend'>
        <div class='wtb-leg'><div class='wtb-leg-dot' style='background:${firstColor}'></div><span style='color:${firstLbl}'>${esc(a.name)}</span></div>
        <div class='wtb-leg'><div class='wtb-leg-dot' style='background:${secondColor}'></div><span style='color:${secondLbl}'>${esc(b.name)}</span></div>
    </div>
</div>`;
  const points = rows.map((r, k) => (r.none ? null : { index: r.i, el: `[data-kc-i='${k}']`, title: r.label,
    rows: [{ name: a.name, value: `${r.first}% (${fmt(r.x)})`, color: accent }, { name: b.name, value: `${r.second}% (${fmt(r.y)})`, color: second }] })).filter(Boolean);
  return boxed(figure, points);
}
