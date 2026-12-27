/**
 * Charts for the Assisted Report port (VF-06). Replaces Apache ECharts 5.5.1
 * (SVG renderer) as configured in assets/charts.js of gusbavia/assisted-report
 * @ 93d90e3 (MIT, Copyright (c) 2026 Gus Bavia) with dependency-free SVG.
 *
 * Reproduced from the ECharts behaviour the source relies on: nice value-axis
 * ticks (splitNumber 5), containLabel grids, the line smoothing algorithm
 * (`smooth: 0.35/0.3/0.25`), linear-gradient areas, category/value axes,
 * stacked waterfall bars, the heatmap cell box and the pie outer-label layout,
 * plus tooltips and the 2.2 s cubicOut entrance (1.8 s for sparklines).
 */
import { EASE } from './motion.mjs';
import { LABELS, fill, figures } from './labels.mjs';

export const COLORS = {
  ACCENT: '#2BFF88', ACCENT_HI: '#7dffb8', GREEN: '#12b76a', RED: '#e5484d', NAVY: '#20252E',
};
export const FONT = '"Instrument Sans", "Inter", system-ui, sans-serif';
export const DARK = { axis: '#5e5e5e', split: 'rgba(255,255,255,0.06)', label: '#ababab', tooltipBg: '#0d0d0d', tooltipInk: '#f1f1f1', tooltipLine: '#262626' };
export const PAPER = { axis: '#9a9fa9', split: 'rgba(32,37,46,0.08)', label: '#5c6270', tooltipBg: '#ffffff', tooltipInk: '#20252E', tooltipLine: '#e3e0d6' };
export const RISK = ['#12b76a', '#8fae4e', '#d9a13c', '#e0703f', '#e5484d'];

/* ------------------------------------------------------------ text helpers */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeXml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const r2 = (n) => Math.round(n * 100) / 100;

/** Money: a minus stands before the "$", as in the tiles and the waterfall's tooltip. */
export const fmtB = (v, labels = LABELS) => figures(labels).billions(v);
/** waterfall label/tooltip sign (charts.js): totals without a plus, U+2212 minus, + for positive steps */
export function waterfallSign(item) {
  return item.value < 0 ? '−' : item.type === 'total' ? '' : '+';
}

/* ----------------------------------------------------------- ECharts maths */
function quantityExponent(val) {
  if (val === 0) return 0;
  let exp = Math.floor(Math.log(val) / Math.LN10);
  if (val / Math.pow(10, exp) >= 10) exp++;
  return exp;
}
/** echarts/src/util/number.ts nice() */
export function nice(val, round) {
  const exponent = quantityExponent(val);
  const exp10 = Math.pow(10, exponent);
  const f = val / exp10;
  let nf;
  if (round) nf = f < 1.5 ? 1 : f < 2.5 ? 2 : f < 4 ? 3 : f < 7 ? 5 : 10;
  else nf = f < 1 ? 1 : f < 2 ? 2 : f < 3 ? 3 : f < 5 ? 5 : 10;
  const v = nf * exp10;
  return exponent >= -20 ? +v.toFixed(exponent < 0 ? -exponent : 0) : v;
}
const roundTo = (v, prec) => (prec > 20 ? +v : +(+v).toFixed(Math.max(prec, 0)));
/** Decimals of a number, also of one that is written with an exponent (2e-7 has seven), like getPrecision() of ECharts. */
function precisionOf(v) {
  const [digits, exponent = 0] = String(v).split('e');
  return Math.max(0, (digits.split('.')[1] ?? '').length - exponent);
}
/**
 * Value-axis extent and ticks like ECharts IntervalScale with splitNumber 5:
 * data extent unioned with 0 (scale: false) unless min/max are fixed.
 */
export function niceScale(dataMin, dataMax, { min, max, splitNumber = 5 } = {}) {
  let lo = min ?? Math.min(0, dataMin);
  let hi = max ?? Math.max(0, dataMax);
  if (hi === lo) hi = lo + 1;
  const interval = nice((hi - lo) / splitNumber, true);
  const prec = Math.max(precisionOf(interval), 0) + 2;
  if (min === undefined) lo = roundTo(Math.floor(lo / interval) * interval, prec);
  if (max === undefined) hi = roundTo(Math.ceil(hi / interval) * interval, prec);
  const ticks = [];
  for (let v = lo, last; v <= hi + interval * 1e-9 && v !== last; v = roundTo(v + interval, prec)) { ticks.push(v); last = v; } // a step too small to change v ends the axis
  if (ticks[ticks.length - 1] < hi) ticks.push(hi);
  return { min: lo, max: hi, interval, ticks };
}

/** echarts/src/chart/line/poly.ts drawSegment() with smooth > 0, smoothMonotone null. */
export function smoothPath(points, smooth, move = true) {
  const mn = Math.min, mx = Math.max;
  let d = '';
  let prevX, prevY, cpx0, cpy0, cpx1, cpy1;
  const n = points.length;
  for (let idx = 0; idx < n; idx++) {
    const [x, y] = points[idx];
    if (idx === 0) {
      d += `${move ? 'M' : 'L'}${r2(x)} ${r2(y)}`;
      cpx0 = x; cpy0 = y;
    } else {
      const dx = x - prevX, dy = y - prevY;
      if (dx * dx + dy * dy < 0.5) continue; // tiny segment ignored (prev point kept)
      if (smooth > 0) {
        let nextCpx0, nextCpy0;
        if (idx + 1 >= n) {
          cpx1 = x; cpy1 = y;
        } else {
          const [nextX, nextY] = points[idx + 1];
          let vx = nextX - prevX, vy = nextY - prevY;
          const dx0 = x - prevX, dx1 = nextX - x, dy0 = y - prevY, dy1 = nextY - y;
          const lenPrevSeg = Math.sqrt(dx0 * dx0 + dy0 * dy0);
          const lenNextSeg = Math.sqrt(dx1 * dx1 + dy1 * dy1);
          const ratioNextSeg = lenNextSeg / (lenNextSeg + lenPrevSeg);
          cpx1 = x - vx * smooth * (1 - ratioNextSeg);
          cpy1 = y - vy * smooth * (1 - ratioNextSeg);
          nextCpx0 = x + vx * smooth * ratioNextSeg;
          nextCpy0 = y + vy * smooth * ratioNextSeg;
          nextCpx0 = mn(nextCpx0, mx(nextX, x));
          nextCpy0 = mn(nextCpy0, mx(nextY, y));
          nextCpx0 = mx(nextCpx0, mn(nextX, x));
          nextCpy0 = mx(nextCpy0, mn(nextY, y));
          vx = nextCpx0 - x; vy = nextCpy0 - y;
          cpx1 = x - vx * lenPrevSeg / lenNextSeg;
          cpy1 = y - vy * lenPrevSeg / lenNextSeg;
          cpx1 = mn(cpx1, mx(prevX, x));
          cpy1 = mn(cpy1, mx(prevY, y));
          cpx1 = mx(cpx1, mn(prevX, x));
          cpy1 = mx(cpy1, mn(prevY, y));
          vx = x - cpx1; vy = y - cpy1;
          nextCpx0 = x + vx * lenNextSeg / lenPrevSeg;
          nextCpy0 = y + vy * lenNextSeg / lenPrevSeg;
        }
        d += `C${r2(cpx0)} ${r2(cpy0)} ${r2(cpx1)} ${r2(cpy1)} ${r2(x)} ${r2(y)}`;
        cpx0 = nextCpx0; cpy0 = nextCpy0;
      } else {
        d += `L${r2(x)} ${r2(y)}`;
      }
    }
    prevX = x; prevY = y;
  }
  return d;
}

/** zrender subPixelOptimize for 1 px lines */
export function crisp(position, lineWidth = 1, positive = true) {
  const doubled = Math.round(position * 2);
  return (doubled + Math.round(lineWidth)) % 2 === 0 ? doubled / 2 : (doubled + (positive ? 1 : -1)) / 2;
}

/** Without the noise of a running sum (48.2 - 18.7 = 29.500000000000004). The source keeps two decimals, too few for millions. */
const tidy = (v) => Math.round(v * 1e9) / 1e9;
/** charts.js cash-waterfall base/len/colour stacking */
export function waterfallLayout(wf) {
  let run = 0;
  return wf.map((it) => {
    let base, len, color;
    if (it.type === 'total') {
      if (run === 0) run = it.value;
      base = Math.min(0, run); len = Math.abs(run); color = COLORS.NAVY; // a total below zero hangs from the zero line
    } else if (it.value < 0) {
      const after = run + it.value;
      base = after; len = -it.value; color = COLORS.RED; run = after;
    } else {
      base = run; len = it.value; color = COLORS.GREEN; run += it.value;
    }
    return { name: it.name, base: tidy(base), len: tidy(len), color, label: waterfallSign(it) + Math.abs(it.value).toFixed(1), item: it };
  });
}

/** charts.js aging-heatmap cell colours: hue by bucket, alpha by amount / column max */
export function heatmapCells(aging, labels = LABELS) {
  const { millions } = figures(labels);
  const colMax = aging.buckets.map((_, j) => Math.max(...aging.values.map((row) => row[j])));
  const cells = [];
  aging.values.forEach((row, i) => row.forEach((v, j) => {
    const strength = 0.14 + 0.86 * (colMax[j] > 0 ? Math.max(0, v / colMax[j]) : 0);
    cells.push({ i, j, value: v, strength,
      color: RISK[j] + Math.round(strength * 255).toString(16).padStart(2, '0'),
      ink: strength > 0.55 ? '#ffffff' : COLORS.NAVY, label: millions(v) });
  }));
  return cells;
}

/** Pie angles (radians, screen y-down) like ECharts: startAngle 90, clockwise. */
export function pieAngles(values, startAngleDeg = 90) {
  const sum = values.reduce((a, b) => a + b, 0);
  let a = -startAngleDeg * Math.PI / 180;
  return values.map((v) => {
    const span = sum ? (v / sum) * Math.PI * 2 : 0;
    const out = { start: a, end: a + span, mid: a + span / 2, percent: sum ? +(v / sum * 100).toFixed(2) : 0 };
    a += span;
    return out;
  });
}

/** ECharts pie outer label: line points and text anchor (labelLine length 15/15, distance 5). */
export function pieLabel(cx, cy, r, mid, len = 15, len2 = 15, distance = 5) {
  const nx = Math.cos(mid), ny = Math.sin(mid);
  const x1 = cx + r * nx, y1 = cy + r * ny;
  const x2 = x1 + nx * len, y2 = y1 + ny * len;
  const x3 = x2 + (nx < 0 ? -1 : 1) * len2, y3 = y2;
  return { points: [[x1, y1], [x2, y2], [x3, y3]], x: x3 + (nx < 0 ? -distance : distance), y: y3, align: nx > 0 ? 'left' : 'right' };
}

export function sectorPath(cx, cy, r0, r, a0, a1) {
  const span = a1 - a0;
  if (Math.abs(span) < 1e-6) return '';
  const large = Math.abs(span) > Math.PI ? 1 : 0;
  const p = (rad, a) => `${r2(cx + rad * Math.cos(a))} ${r2(cy + rad * Math.sin(a))}`;
  if (Math.abs(span) >= Math.PI * 2 - 1e-6) {
    const m = a0 + Math.PI;
    return `M${p(r, a0)}A${r} ${r} 0 1 1 ${p(r, m)}A${r} ${r} 0 1 1 ${p(r, a0)}M${p(r0, a0)}A${r0} ${r0} 0 1 0 ${p(r0, m)}A${r0} ${r0} 0 1 0 ${p(r0, a0)}Z`;
  }
  return `M${p(r, a0)}A${r} ${r} 0 ${large} 1 ${p(r, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z`;
}

/** Rect with per-corner radii [tl, tr, br, bl] (ECharts borderRadius order). */
export function roundRectPath(x, y, w, h, [tl, tr, br, bl] = [0, 0, 0, 0]) {
  if (w <= 0 || h <= 0) return '';
  const k = Math.min(1, w / ((tl || 0) + (tr || 0) || 1), h / ((tl || 0) + (bl || 0) || 1));
  [tl, tr, br, bl] = [tl * k, tr * k, br * k, bl * k].map((v) => Math.min(v, w / 2, h / 2));
  return `M${r2(x + tl)} ${r2(y)}H${r2(x + w - tr)}${tr ? `A${r2(tr)} ${r2(tr)} 0 0 1 ${r2(x + w)} ${r2(y + tr)}` : ''}`
    + `V${r2(y + h - br)}${br ? `A${r2(br)} ${r2(br)} 0 0 1 ${r2(x + w - br)} ${r2(y + h)}` : ''}`
    + `H${r2(x + bl)}${bl ? `A${r2(bl)} ${r2(bl)} 0 0 1 ${r2(x)} ${r2(y + h - bl)}` : ''}`
    + `V${r2(y + tl)}${tl ? `A${r2(tl)} ${r2(tl)} 0 0 1 ${r2(x + tl)} ${r2(y)}` : ''}Z`;
}

/** zrender textContain.getLineHeight(): the width of '国' in the font */
const lineHeightOf = (measure, font, size) => measure('国', font) || size;
/*
 * Font used to MEASURE axis labels for containLabel. Observed in the source
 * (ECharts 5.5.1 in Chromium, 2026-12-09): the grid is laid out with label
 * widths measured in the default 'sans-serif' family, while the labels are
 * drawn in Instrument Sans. Reproducing that keeps every grid edge in place.
 */
export const fontString = (size, weight = 'normal') => `normal ${weight} ${size}px sans-serif`;
/** ECharts rotateTextRect() */
export function rotatedRect(w, h, deg) {
  const a = deg * Math.PI / 180;
  return { width: w * Math.abs(Math.cos(a)) + Math.abs(h * Math.sin(a)), height: w * Math.abs(Math.sin(a)) + Math.abs(h * Math.cos(a)) };
}

/* ---------------------------------------------------------- SVG building */
const text = (x, y, str, { size = 11, weight, fill, anchor = 'middle', rotate, opacity } = {}) =>
  `<text x="${r2(x)}" y="${r2(y)}" dominant-baseline="central" text-anchor="${anchor}" font-size="${size}"`
  + (weight ? ` font-weight="${weight}"` : '') + ` fill="${fill}"`
  + (rotate ? ` transform="rotate(${-rotate} ${r2(x)} ${r2(y)})"` : '')
  + (opacity !== undefined && opacity < 1 ? ` opacity="${r2(opacity)}"` : '') + `>${escapeXml(str)}</text>`;
const anchorOf = (align) => (align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle');

/* the source writes "FY25" into its labels: the last of its five years */
const reportYear = (F) => (F.years && F.years.length ? String(F.years[F.years.length - 1]) : 'Latest');
/** Quarters per axis label. The source labels one of four (20 quarters, 5 labels); other lengths also get about five. */
export const labelStep = (n) => (n <= 5 ? 1 : n <= 10 ? 2 : 4 * Math.ceil(n / 20));

/**
 * Chart specs keyed by the source's data-chart attribute. Each returns
 * { duration, layout(W, H, measure), draw(L, p, hover), hit(L, x, y), tip(L, hit), label }.
 * p is the eased entrance progress (1 = settled).
 * fitLabels (not in the source): on a narrow page the donut shrinks until its labels fit, the column labels of the
 * heatmap wrap and the bars of the waterfall get thinner instead of overlapping.
 * labels: a full set of texts from labels.mjs; the default is the source's.
 */
export function chartSpec(key, F, { fitLabels = false, labels = LABELS } = {}) {
  const { billions, axisBillions, percent } = figures(labels);
  const year = reportYear(F);
  switch (key) {
    case 'spark-revenue': return spark(F.revenueMonthly, labels.altSparkRevenue, year);
    case 'spark-ebitda': return spark(F.ebitdaMonthly, labels.altSparkEbitda, year);
    case 'spark-fcf': return spark(F.fcfMonthly, labels.altSparkFcf, year);
    case 'spark-eps': return spark(F.epsTrailing, labels.altSparkEps, year);
    case 'revenue-area': {
      const at = (i) => `${F.quarters.at(i)} ${billions(F.revenueByQuarter.at(i))}`;
      return lineChart({
        pal: DARK, cats: F.quarters, values: F.revenueByQuarter, name: labels.tipRevenue, smooth: 0.35,
        grid: { left: 8, right: 40, top: 32, bottom: 8 }, labelInterval: labelStep(F.quarters.length) - 1, yFmt: axisBillions, tipFmt: billions,
        area: true, markLast: { label: billions(F.revenueByQuarter.at(-1)), usual: fmtB(F.revenueByQuarter.at(-1)) },
        label: fill(labels.altRevenue, { currency: labels.currencyName, first: at(0), last: at(-1) }),
      });
    }
    case 'margin-line': return lineChart({
      pal: DARK, cats: F.years, values: F.marginByYear, name: labels.tipMargin, smooth: 0.3,
      grid: { left: 8, right: 8, top: 24, bottom: 8 }, yFmt: percent, yMin: Math.min(...F.marginByYear) >= 18 ? 18 : undefined, tipFmt: (v) => percent(v.toFixed(1)),
      symbols: true, pointLabels: percent,
      label: fill(labels.altMargin, { list: F.years.map((y, i) => `${y} ${percent(F.marginByYear[i])}`).join(', ') }),
    });
    case 'segment-bars': return segmentBars(F, labels);
    case 'cash-waterfall': return waterfall(F, fitLabels, labels);
    case 'aging-heatmap': return heatmap(F, fitLabels, labels);
    case 'region-donut': return donut(F, fitLabels, labels);
    default: return null;
  }
}

/** Pixels an amount needs beyond the source's "$12.8B", for which the source leaves its fixed room. */
const extraRoom = (measure, font, text, usual) => Math.max(0, measure(text, font) - measure(usual, font));

function spark(series, label, year) {
  const lo = Math.min(...series), hi = Math.max(...series);
  const min = lo * (lo < 0 ? 1.03 : 0.97), max = hi * (hi < 0 ? 0.99 : 1.01); // the source's 3 % and 1 % of room, also below zero
  return {
    duration: 1.8, label: fill(label, { year, first: String(series[0]), last: String(series.at(-1)) }),
    layout(W, H) {
      const gx = 0, gy = 4, gw = W - 2, gh = H - 4;
      const pts = series.map((v, i) => [gx + (series.length > 1 ? i * gw / (series.length - 1) : gw / 2), gy + gh - (v - min) / (max - min || 1) * gh]);
      return { W, H, gx, gy, gw, gh, pts };
    },
    draw(L, p) {
      const line = smoothPath(L.pts, 0.25);
      const last = L.pts[L.pts.length - 1], first = L.pts[0];
      const area = `${line}L${r2(last[0])} ${r2(L.gy + L.gh)}L${r2(first[0])} ${r2(L.gy + L.gh)}Z`;
      const clip = clipRect(L, p, 1.5);
      return `<defs><linearGradient id="{id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(43,255,136,0.25)"/><stop offset="1" stop-color="rgba(43,255,136,0)"/></linearGradient>${clip.def}</defs>`
        + `<g clip-path="url(#{id}c)"><path d="${area}" fill="url(#{id}g)" fill-opacity="0.7"/><path d="${line}" fill="none" stroke="${COLORS.ACCENT}" stroke-width="1.5" stroke-linejoin="bevel"/></g>`;
    },
  };
}

/* the clip rectangle ECharts animates for line series (grid rect grown by the line width) */
function clipRect(L, p, lw) {
  const x = L.gx - lw / 2, y = L.gy - lw / 2 - 2, w = (L.gw + lw) * p, h = L.gh + lw + 4;
  return { def: `<clipPath id="{id}c"><rect x="${r2(x)}" y="${r2(y - 20)}" width="${r2(Math.max(0, w))}" height="${r2(h + 40)}"/></clipPath>`, edge: x + w };
}

function valueAxisLabels(ticks, fmt, measure, font) {
  const labels = ticks.map(fmt);
  return { labels, width: Math.max(...labels.map((s) => measure(s, font))) };
}

function lineChart(o) {
  const n = o.values.length;
  const scale = niceScale(Math.min(...o.values), Math.max(...o.values), o.yMin !== undefined ? { min: o.yMin } : {});
  return {
    duration: 2.2, label: o.label,
    layout(W, H, measure) {
      const font = fontString(11);
      const lh = lineHeightOf(measure, font, 11);
      const yl = valueAxisLabels(scale.ticks, o.yFmt, measure, font);
      const gx = o.grid.left + yl.width + 8;
      const gy = o.grid.top;
      const more = o.markLast ? extraRoom(measure, fontString(13, 600), o.markLast.label, o.markLast.usual) / 2 : 0; // it is centred on the last point
      const gw = W - o.grid.left - o.grid.right - more - yl.width - 8;
      const gh = H - o.grid.top - o.grid.bottom - lh - 8;
      const ypos = (v) => gy + gh - (v - scale.min) / (scale.max - scale.min) * gh;
      const pts = o.values.map((v, i) => [gx + (n > 1 ? i * gw / (n - 1) : gw / 2), ypos(v)]);
      return { W, H, gx, gy, gw, gh, lh, pts, ypos, yl };
    },
    draw(L, p, hover) {
      const pal = o.pal;
      let s = '';
      // split lines + y labels
      scale.ticks.forEach((t, i) => {
        const y = crisp(L.ypos(t));
        s += `<path d="M${r2(L.gx)} ${y}H${r2(L.gx + L.gw)}" stroke="${pal.split}" stroke-width="1" fill="none"/>`;
        s += text(L.gx - 8, L.ypos(t), L.yl.labels[i], { fill: pal.axis, anchor: 'end' });
      });
      // x axis line (onZero / bottom) + labels
      const ax = crisp(L.gy + L.gh);
      s += `<path d="M${r2(L.gx)} ${ax}H${r2(L.gx + L.gw)}" stroke="${pal.split}" stroke-width="1" fill="none"/>`;
      const step = (o.labelInterval ?? 0) + 1;
      o.cats.forEach((c, i) => { if (i % step === 0) s += text(L.pts[i][0], L.gy + L.gh + 8 + L.lh / 2, c, { fill: pal.axis }); });
      // axis pointer
      if (hover && hover.index !== undefined) {
        const x = crisp(L.pts[hover.index][0]);
        s += `<path d="M${x} ${r2(L.gy)}V${r2(L.gy + L.gh)}" stroke="${pal.axis}" stroke-width="1" stroke-dasharray="4 4" fill="none"/>`;
      }
      const clip = clipRect(L, p, 2);
      const line = smoothPath(L.pts, o.smooth);
      let defs = clip.def;
      let series = '';
      if (o.area) {
        defs += `<linearGradient id="{id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(43,255,136,0.38)"/><stop offset="0.6" stop-color="rgba(43,255,136,0.08)"/><stop offset="1" stop-color="rgba(43,255,136,0)"/></linearGradient>`;
        const last = L.pts[n - 1], first = L.pts[0];
        series += `<path d="${line}L${r2(last[0])} ${r2(L.gy + L.gh)}L${r2(first[0])} ${r2(L.gy + L.gh)}Z" fill="url(#{id}g)" fill-opacity="0.7"/>`;
      }
      series += `<path d="${line}" fill="none" stroke="${COLORS.ACCENT}" stroke-width="2" stroke-linejoin="bevel"/>`;
      s += `<defs>${defs}</defs><g clip-path="url(#{id}c)">${series}</g>`;
      if (o.symbols) {
        L.pts.forEach(([x, y], i) => {
          const k = popIn(p, x, L, clip);
          if (k <= 0) return;
          const r = 3.5 * k * (hover && hover.index === i ? 1.2 : 1);
          s += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${COLORS.ACCENT}" stroke="#030303" stroke-width="2"/>`;
          // label 'top', distance 5, above the symbol box incl. half its 2 px stroke (measured against ECharts)
          s += text(x, y - 3.5 - 1 - 5 - L.lh / 2, o.pointLabels(o.values[i]), { fill: '#ababab', opacity: k });
        });
      }
      if (o.markLast) {
        const [x, y] = L.pts[n - 1];
        const k = p;
        if (k > 0) {
          s += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(4 * k)}" fill="${COLORS.ACCENT_HI}" stroke="#030303" stroke-width="2"/>`;
          s += text(x, y - 16, o.markLast.label, { size: 13, weight: 600, fill: '#f1f1f1', opacity: Math.min(1, k * 1.5) });
        }
      }
      return s;
    },
    hit(L, x, y) {
      if (x < L.gx - 10 || x > L.gx + L.gw + 10 || y < L.gy - 10 || y > L.gy + L.gh + 10) return null;
      let best = 0;
      L.pts.forEach(([px], i) => { if (Math.abs(px - x) < Math.abs(L.pts[best][0] - x)) best = i; });
      return { index: best };
    },
    tip(L, h) {
      return { pal: o.pal, head: o.cats[h.index], rows: [{ color: COLORS.ACCENT, name: o.name, value: o.tipFmt(o.values[h.index]) }] };
    },
  };
}

/* symbols/labels pop in as the clip edge passes them (ECharts line entrance) */
function popIn(p, x, L, clip) {
  if (p >= 1) return 1;
  const reach = clip.edge - x;
  return reach < 0 ? 0 : Math.min(1, reach / 24);
}

const BAR_ROOM = 48; // the least the bars keep beside the names when an amount is longer than the source's

function segmentBars(F, labels) {
  const { billions } = figures(labels);
  const segs = [...F.segments].sort((a, b) => a.revenue - b.revenue);
  const scale = niceScale(0, Math.max(...segs.map((s) => s.revenue)));
  return {
    duration: 2.2,
    label: fill(labels.altSegments, { year: reportYear(F), list: [...segs].reverse().map((s) => `${s.name} ${billions(s.revenue)}`).join(', ') }),
    layout(W, H, measure) {
      const font = fontString(13, 500);
      const lw = Math.max(...segs.map((s) => measure(s.name, font)));
      const more = Math.max(...segs.map((s) => extraRoom(measure, fontString(13, 600), billions(s.revenue), fmtB(s.revenue))));
      const end = 48 + more, beside = W - 8 - end - lw - 8;
      const above = more > 0 && beside < BAR_ROOM; // a long unit on a narrow page: each name goes above its bar
      const gx = above ? 8 : 8 + lw + 8, gy = 8, gw = above ? W - 8 - end : beside, gh = H - 16;
      const band = gh / segs.length, h = above ? Math.max(4, Math.min(26, band - 20)) : 26;
      const bars = segs.map((s, i) => {
        const cy = gy + gh - (i + 0.5) * band + (above ? 9 : 0);
        const len = (s.revenue - scale.min) / (scale.max - scale.min) * gw;
        return { s, i, cy, len, x: gx, y: cy - h / 2, h, color: i === segs.length - 1 ? COLORS.GREEN : COLORS.NAVY };
      });
      return { W, H, gx, gy, gw, gh, band, bars, end, above };
    },
    draw(L, p, hover) {
      let s = '';
      if (hover && hover.index !== undefined) {
        const y = crisp(L.bars[hover.index].cy);
        s += `<path d="M${r2(L.gx)} ${y}H${r2(L.gx + L.gw)}" stroke="${PAPER.axis}" stroke-width="1" stroke-dasharray="4 4" fill="none"/>`;
      }
      for (const b of L.bars) {
        s += L.above
          ? text(L.gx, b.y - 10, b.s.name, { size: 13, weight: 500, fill: COLORS.NAVY, anchor: 'start' })
          : text(L.gx - 8, b.cy, b.s.name, { size: 13, weight: 500, fill: COLORS.NAVY, anchor: 'end' });
        const w = b.len * p;
        s += `<path d="${roundRectPath(b.x, b.y, w, b.h, [0, 2, 2, 0])}" fill="${b.color}"${hover && hover.index === b.i ? ' fill-opacity="0.9"' : ''}/>`;
        if (p > 0) s += text(b.x + w + 5, b.cy, billions(b.s.revenue), { size: 13, weight: 600, fill: COLORS.NAVY, anchor: 'start' });
      }
      return s;
    },
    hit(L, x, y) {
      if (x < L.gx || x > L.gx + L.gw + L.end || y < L.gy || y > L.gy + L.gh) return null;
      const i = Math.min(L.bars.length - 1, Math.max(0, Math.floor((L.gy + L.gh - y) / L.band)));
      return { index: i };
    },
    tip(L, h) {
      const b = L.bars[h.index];
      return { pal: PAPER, head: b.s.name, rows: [{ color: b.color, name: fill(labels.tipSegment, { year: reportYear(F) }), value: billions(b.s.revenue) }] };
    },
  };
}

function waterfall(F, fitLabels, labels) {
  const { billions, axisBillions } = figures(labels);
  const wf = waterfallLayout(F.waterfall);
  const scale = niceScale(Math.min(...wf.map((b) => b.base)), Math.max(...wf.map((b) => b.base + b.len)));
  return {
    duration: 2.2,
    label: fill(labels.altWaterfall, { year: reportYear(F), currency: labels.currencyName, list: F.waterfall.map((it) => `${it.name} ${waterfallSign(it)}${Math.abs(it.value).toFixed(1)}`).join(', ') }),
    layout(W, H, measure) {
      const font = fontString(11);
      const lh = lineHeightOf(measure, font, 11);
      const yl = valueAxisLabels(scale.ticks, axisBillions, measure, font);
      const rot = Math.max(...wf.map((b) => rotatedRect(measure(b.name, font), lh, 18).height));
      const gx = 8 + yl.width + 8, gy = 34, gw = W - 16 - yl.width - 8, gh = H - 34 - 8 - rot - 8;
      const band = gw / wf.length;
      const ypos = (v) => gy + gh - (v - scale.min) / (scale.max - scale.min) * gh;
      const w = fitLabels ? Math.min(36, band * 0.8) : 36;
      const bars = wf.map((b, i) => {
        const cx = gx + (i + 0.5) * band;
        const y0 = ypos(b.base), y1 = ypos(b.base + b.len);
        return { ...b, i, cx, x: cx - w / 2, w, top: y1, bottom: y0 };
      });
      return { W, H, gx, gy, gw, gh, lh, yl, ypos, band, bars };
    },
    draw(L, p, hover) {
      let s = '';
      scale.ticks.forEach((t, i) => {
        const y = crisp(L.ypos(t));
        s += `<path d="M${r2(L.gx)} ${y}H${r2(L.gx + L.gw)}" stroke="${PAPER.split}" stroke-width="1" fill="none"/>`;
        s += text(L.gx - 8, L.ypos(t), L.yl.labels[i], { fill: PAPER.axis, anchor: 'end' });
      });
      const ax = crisp(L.gy + L.gh);
      s += `<path d="M${r2(L.gx)} ${ax}H${r2(L.gx + L.gw)}" stroke="${PAPER.split}" stroke-width="1" fill="none"/>`;
      for (const b of L.bars) {
        s += text(b.cx, L.gy + L.gh + 8, b.name, { fill: PAPER.label, anchor: 'end', rotate: 18 });
        const h = (b.bottom - b.top) * p;
        const y = b.bottom - h;
        s += `<path d="${roundRectPath(b.x, y, b.w, h, [2, 2, 0, 0])}" fill="${b.color}"${hover && hover.index === b.i ? ' fill-opacity="0.9"' : ''}/>`;
        if (p > 0) s += text(b.cx, y - 5 - L.lh / 2, b.label, { weight: 600, fill: COLORS.NAVY });
      }
      return s;
    },
    hit(L, x, y) {
      const b = L.bars.find((q) => x >= q.x && x <= q.x + q.w && y >= q.top - 2 && y <= q.bottom + 2);
      return b ? { index: b.i } : null;
    },
    tip(L, h) {
      const b = L.bars[h.index];
      return { pal: PAPER, text: `${b.name}: ${waterfallSign(b.item)}${billions(Math.abs(b.item.value))}` };
    },
  };
}

/** Words of `label` in as many lines as it takes to stay within `room` (a single long word may still be wider). */
function wrapLabel(label, room, width) {
  return String(label).split(' ').reduce((lines, word) => {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    return lines.length && width(longer) > room ? [...lines, word] : [...lines.slice(0, -1), longer];
  }, []);
}

function heatmap(F, fitLabels, labels) {
  const A = F.aging;
  const cells = heatmapCells(A, labels);
  const { millions } = figures(labels);
  return {
    duration: 0,
    label: fill(labels.altAging, { currency: labels.currencyName, list: A.bands.map((b, i) => `${b}: ${A.buckets.map((k, j) => `${k} ${millions(A.values[i][j])}`).join(', ')}`).join('. ') }),
    layout(W, H, measure) {
      const xf = fontString(11, 600), yf = fontString(12.5, 500);
      const lh = lineHeightOf(measure, xf, 11);
      const yw = Math.max(...A.bands.map((b) => measure(b, yf)));
      const gx = 8 + yw + 8, gw = W - 16 - yw - 8, bw = gw / A.buckets.length;
      const heads = A.buckets.map((b) => (fitLabels ? wrapLabel(b, bw - 4, (s) => measure(s, xf)) : [b]));
      const headH = lh * Math.max(...heads.map((h) => h.length));
      const gy = 8 + headH + 8, gh = H - 16 - headH - 8, bh = gh / A.bands.length;
      const rects = cells.map((c) => {
        const px = gx + (c.j + 0.5) * bw, py = gy + (c.i + 0.5) * bh;
        // ECharts 5.5.1 heatmap on a cartesian grid: the cell is the exact band rectangle
        return { ...c, px, py, x: px - bw / 2, y: py - bh / 2, w: bw, h: bh };
      });
      return { W, H, gx, gy, gw, gh, lh, bw, bh, rects, heads };
    },
    draw(L, p, hover) {
      let s = '';
      L.heads.forEach((lines, j) => lines.forEach((line, k) => { s += text(L.gx + (j + 0.5) * L.bw, L.gy - 8 - L.lh * (lines.length - 1 - k) - L.lh / 2, line, { weight: 600, fill: PAPER.label }); }));
      A.bands.forEach((b, i) => { s += text(L.gx - 8, L.gy + (i + 0.5) * L.bh, b, { size: 12.5, weight: 500, fill: COLORS.NAVY, anchor: 'end' }); });
      for (const c of L.rects) {
        const hot = hover && hover.i === c.i && hover.j === c.j;
        s += `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${r2(c.w)}" height="${r2(c.h)}" rx="6" ry="6" fill="${c.color}" stroke="#f6f5f0" stroke-width="4"${hot ? ' filter="url(#{id}s)"' : ''}/>`;
        s += text(c.px, c.py, c.label, { size: 12, weight: 600, fill: c.ink });
      }
      if (hover) s = `<defs><filter id="{id}s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="rgba(32,37,46,0.25)"/></filter></defs>` + s;
      return s;
    },
    hit(L, x, y) {
      const c = L.rects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
      return c ? { i: c.i, j: c.j } : null;
    },
    tip(L, h) {
      return { pal: PAPER, text: `${A.bands[h.i]} · ${A.buckets[h.j]}: ${millions(A.values[h.i][h.j])}` };
    },
  };
}

function donut(F, fitLabels, labels) {
  const { percent } = figures(labels);
  const data = [
    { name: 'Americas', value: F.regions[0].share, color: COLORS.NAVY },
    { name: 'EMEA', value: F.regions[1].share, color: COLORS.GREEN },
    { name: 'APAC', value: F.regions[2].share, color: '#9a9fa9' },
  ];
  // the source labels the three slices by position; names follow the data when it is replaced
  data.forEach((d, i) => { if (F.regions[i] && F.regions[i].name) d.name = F.regions[i].name; });
  const angles = pieAngles(data.map((d) => d.value));
  const shareText = (d) => percent(+d.value.toFixed(2)); // the given share, as in the tooltip and the text alternative: shares need not add up to 100
  return {
    duration: 2.2,
    label: fill(labels.altRegions, { year: reportYear(F), list: data.map((d) => `${d.name} ${percent(d.value)}`).join(', ') }),
    layout(W, H, measure) {
      const R = Math.min(W, H) / 2;
      let r = R * 0.84;
      if (fitLabels) data.forEach((d, i) => { // pieLabel(): 15 px along the ray, 15 px sideways, 5 px gap, then the text
        const nx = Math.abs(Math.cos(angles[i].mid));
        const room = W / 2 - 20 - 15 * nx - Math.max(measure(d.name, `12px ${FONT}`), measure(shareText(d), `12px ${FONT}`));
        if (nx * r > room) r = Math.max(24, room / nx);
      });
      return { W, H, cx: W / 2, cy: H / 2, r0: r === R * 0.84 ? R * 0.62 : r * 0.62 / 0.84, r };
    },
    draw(L, p, hover) {
      let s = '';
      const a0 = angles[0].start;
      data.forEach((d, i) => {
        const a = angles[i];
        const start = a0 + (a.start - a0) * p, end = a0 + (a.end - a0) * p;
        const hot = hover && hover.index === i;
        s += `<path d="${sectorPath(L.cx, L.cy, L.r0, L.r + (hot ? 5 : 0), start, end)}" fill="${d.color}" stroke="#f6f5f0" stroke-width="3" stroke-linejoin="round"/>`;
      });
      const op = Math.min(1, p);
      if (op > 0) data.forEach((d, i) => {
        const lab = pieLabel(L.cx, L.cy, L.r, angles[i].mid);
        s += `<polyline points="${lab.points.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ')}" fill="none" stroke="${PAPER.axis}" stroke-width="1"${op < 1 ? ` opacity="${r2(op)}"` : ''}/>`;
        const anchor = anchorOf(lab.align);
        s += text(lab.x, lab.y - 8.5, d.name, { size: 12, fill: COLORS.NAVY, anchor, opacity: op });
        s += text(lab.x, lab.y + 8.5, shareText(d), { size: 12, fill: COLORS.NAVY, anchor, opacity: op });
      });
      return s;
    },
    hit(L, x, y) {
      const dx = x - L.cx, dy = y - L.cy, d = Math.hypot(dx, dy);
      if (d < L.r0 || d > L.r + 5) return null;
      let a = Math.atan2(dy, dx);
      const a0 = angles[0].start;
      while (a < a0) a += Math.PI * 2;
      const i = angles.findIndex((q) => a >= q.start && a < q.end);
      return i < 0 ? null : { index: i };
    },
    tip(L, h) { return { pal: PAPER, text: `${data[h.index].name}: ${percent(data[h.index].value)}` }; },
  };
}

/* ------------------------------------------------------------- DOM mount */
let uid = 0;
function canvasMeasure() {
  const ctx = document.createElement('canvas').getContext('2d');
  return (str, font) => { if (!ctx) return str.length * 6; ctx.font = font; return ctx.measureText(str).width; };
}

/**
 * Render chart `key` into `el` and play its entrance. Returns { destroy, rerender }.
 */
export function mountChart(el, key, F, { reduce = false, fitLabels = false, labels = LABELS } = {}) {
  const spec = chartSpec(key, F, { fitLabels, labels });
  if (!spec) return null;
  const id = `arc${++uid}-`;
  const measure = canvasMeasure();
  let L = null;
  let progress = reduce || !spec.duration ? 1 : 0;
  let hover = null;
  let raf = 0;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', spec.label);
  const svgHost = document.createElement('div');
  svgHost.style.cssText = 'position:relative;width:100%;height:100%;';
  const tip = document.createElement('div');
  tip.className = 'ar-tip';
  tip.setAttribute('aria-hidden', 'true');
  el.replaceChildren(svgHost, tip);

  const paint = () => {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    if (!L || L.W !== W || L.H !== H) L = spec.layout(W, H, measure);
    const p = EASE.cubicOut(progress);
    svgHost.innerHTML = `<svg class="ar-svg" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${spec.draw(L, p, hover).replaceAll('{id}', id)}</svg>`;
  };
  const start = performance.now();
  const loop = () => {
    progress = Math.min(1, (performance.now() - start) / (spec.duration * 1000));
    paint();
    if (progress < 1) raf = requestAnimationFrame(loop);
  };
  if (progress < 1) loop(); else paint();

  const showTip = (h, ev) => {
    if (!spec.tip || !h) { tip.classList.remove('ar-is-on'); return; }
    const t = spec.tip(L, h);
    tip.style.background = t.pal.tooltipBg; tip.style.borderColor = t.pal.tooltipLine; tip.style.color = t.pal.tooltipInk;
    tip.replaceChildren();
    if (t.text) tip.textContent = t.text;
    else {
      const head = document.createElement('div'); head.className = 'ar-tip-head'; head.textContent = t.head;
      tip.append(head);
      for (const r of t.rows) {
        const row = document.createElement('div'); row.className = 'ar-tip-row';
        const dot = document.createElement('span'); dot.className = 'ar-tip-dot'; dot.style.background = r.color;
        const name = document.createElement('span'); name.textContent = r.name;
        const val = document.createElement('b'); val.textContent = r.value;
        row.append(dot, name, val); tip.append(row);
      }
    }
    const box = el.getBoundingClientRect();
    let x = ev.clientX - box.left + 20, y = ev.clientY - box.top + 20;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    if (x + tw > box.width) x -= tw + 40;
    if (y + th > box.height) y -= th + 40;
    tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    tip.classList.add('ar-is-on');
  };
  const onMove = (ev) => {
    if (!L || !spec.hit) return;
    const box = el.getBoundingClientRect();
    const h = spec.hit(L, ev.clientX - box.left, ev.clientY - box.top);
    const changed = JSON.stringify(h) !== JSON.stringify(hover);
    hover = h;
    if (changed && progress >= 1) paint();
    showTip(h, ev);
  };
  const onLeave = () => { hover = null; tip.classList.remove('ar-is-on'); if (progress >= 1) paint(); };
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerleave', onLeave);
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { L = null; if (progress >= 1) paint(); });
    ro.observe(el);
  }
  return {
    rerender() { L = null; paint(); },
    finish() { progress = 1; cancelAnimationFrame(raf); paint(); },
    destroy() { cancelAnimationFrame(raf); if (ro) ro.disconnect(); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave); },
  };
}

/** Lazy init like charts.js boot(): each chart builds the first time 25 % of it is visible. */
export function initCharts(root, F, { reduce = false, fitLabels = false, labels = LABELS } = {}) {
  const els = [...root.querySelectorAll('[data-chart]')];
  const charts = [];
  let io = null;
  const ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  let destroyed = false;
  const build = (el) => ready.then(() => { if (!destroyed) charts.push(mountChart(el, el.dataset.chart, F, { reduce, fitLabels, labels })); });
  if (reduce || typeof IntersectionObserver === 'undefined') {
    els.forEach(build);
  } else {
    io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        build(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.25 });
    els.forEach((el) => io.observe(el));
  }
  return {
    charts,
    finishAll() { charts.forEach((c) => c && c.finish()); },
    destroy() { destroyed = true; if (io) io.disconnect(); charts.forEach((c) => c && c.destroy()); },
  };
}
