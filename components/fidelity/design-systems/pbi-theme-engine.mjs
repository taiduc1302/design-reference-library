// PBI Theme Gen colour engine - JavaScript port of the algorithm documented in
// gusbavia/pbi-theme@3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e references/color-engine.md,
// references/accessibility.md and references/layout-templates.md (MIT, Copyright (c) 2026 Gus Bavia;
// licence copy: LICENSE-pbi-theme.txt). Choices where the docs are ambiguous are listed in SOURCE.md (N-pbi-*).
// Twin of the Python engine in scripts/build_design_systems.py; the Node tests compare both on the same inputs.
// No DOM, no dependencies.

/** Engine table rows as parsed from references/color-engine.md (line numbers in that file). */
export const ENGINE_ROWS = Object.freeze([
  // id, mode, hue source, S expression, L expression, line
  ['bg1', 'light', 'primary', '3%', '99%', 23], ['bg2', 'light', 'primary', '4%', '98%', 24], ['bg3', 'light', 'primary', '5%', '95%', 25],
  ['bg1', 'dark', 'primary', '8%', '8%', 32], ['bg2', 'dark', 'primary', '7%', '12%', 33], ['bg3', 'dark', 'primary', '6%', '16%', 34],
  ['white', 'dark', 'primary', '6%', '20%', 35],
  ['text_black', 'light', 'primary', '15%', '9%', 43], ['text_primary', 'light', 'primary', '12%', '12%', 44], ['text_dark', 'light', 'primary', '14%', '18%', 45],
  ['text_secondary', 'light', 'primary', '5%', '40%', 46], ['text_muted', 'light', 'primary', '3%', '53%', 47],
  ['text_black', 'dark', 'primary', '5%', '97%', 53], ['text_primary', 'dark', 'primary', '5%', '93%', 54], ['text_dark', 'dark', 'primary', '4%', '85%', 55],
  ['text_secondary', 'dark', 'primary', '4%', '60%', 56], ['text_muted', 'dark', 'primary', '3%', '45%', 57],
  ['border_primary', 'both', 'primary', '4%', '82%', 65], ['border_subtle', 'both', 'primary', '3%', '87%', 66], ['border_light', 'both', 'primary', '4%', '89%', 67],
  ['border_chrome', 'both', 'primary', '6%', '89%', 68], ['border_disabled', 'both', 'primary', '8%', '69%', 69], ['shadow_color', 'both', 'primary', '5%', '76%', 70],
  ['accent_50', 'light', 'secondary', 'S*0.9', '97%', 78], ['accent_50', 'dark', 'secondary', 'S*0.3', '15%', 78],
  ['accent_200', 'light', 'secondary', 'S*0.85', '87%', 79], ['accent_200', 'dark', 'secondary', 'S*0.5', '25%', 79],
  ['accent_400', 'both', 'secondary', 'S*0.8', '65%', 80], ['accent_700', 'both', 'secondary', 'S*1.1', 'L*0.65', 82],
  ['disabled_text', 'both', 'primary', '7%', '58%', 94], ['ref_line', 'both', 'primary', '2%', '37%', 95],
].map(([id, mode, hue, s, l, line]) => Object.freeze({ id, mode, hue, s, l, line })));

export const SLOT_IDS = Object.freeze([
  'bg1', 'bg2', 'bg3', 'white', 'text_black', 'text_primary', 'text_dark', 'text_secondary', 'text_muted',
  'border_primary', 'border_subtle', 'border_light', 'border_chrome', 'border_disabled', 'shadow_color',
  'accent_50', 'accent_200', 'accent_400', 'accent_500', 'accent_700', 'disabled_text', 'ref_line', 'good', 'bad', 'warn',
  'data_1', 'data_2', 'data_3', 'data_4', 'data_5', 'data_6', 'data_7', 'data_8',
  'filter_bg', 'filter_text', 'filter_checkbox', 'outspace_text',
]); // 25 + 8 + 4 = 37 (README "37-Color Semantic Engine")

export const ACCESSIBILITY_MODES = Object.freeze(['none', 'wcag-aa', 'wcag-aaa', 'low-vision', 'achromatopsia']);
export const UNSUPPORTED_ACCESSIBILITY = Object.freeze(['protanopia', 'deuteranopia', 'tritanopia']);

// ------------------------------------------------------------------ colour maths
export function normHex(value) {
  let v = String(value).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v)) v = [...v].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(v)) throw new TypeError(`not a hex colour: ${value}`);
  return `#${v.toLowerCase()}`;
}

export function hexToRgb(hex) {
  const h = normHex(hex);
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

const roundHalfUp = (x) => Math.floor(x + 0.5);

/** CSS Color 4 HSL; H = 0 for greys. */
export function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d === 0) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (mx === r) h = (((g - b) / d) % 6 + 6) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60) % 360, s * 100, l * 100];
}

/** hsl() to #rrggbb, S and L clamped to 0-100, channels rounded half up. */
export function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const S = Math.min(100, Math.max(0, s)) / 100;
  const L = Math.min(100, Math.max(0, l)) / 100;
  const a = S * Math.min(L, 1 - L);
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${[f(0), f(8), f(4)].map((c) => Math.max(0, Math.min(255, roundHalfUp(c * 255))).toString(16).padStart(2, '0')).join('')}`;
}

export function relativeLuminance(hex) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Contrast truncated to 2 decimals (a failure is never rounded up to a pass). */
export const ratio = (a, b) => Math.floor(contrastRatio(a, b) * 100) / 100;

/** accessibility.md: change lightness only (hue and saturation kept) until every background passes. */
export function adjustForContrast(color, backgrounds, target, darker) {
  const [h, s] = hexToHsl(color);
  let l = hexToHsl(color)[2];
  let c = normHex(color);
  while (Math.min(...backgrounds.map((bg) => contrastRatio(c, bg))) < target) {
    l += darker ? -0.5 : 0.5;
    if (l < 0 || l > 100) return null;
    c = hslToHex(h, s, l);
  }
  return c;
}

// ------------------------------------------------------------------ engine
function evalExpr(expr, base) {
  if (expr.endsWith('%')) return Number(expr.slice(0, -1));
  const m = /^[SL]\*([\d.]+)$/.exec(expr);
  if (m) return base * Number(m[1]);
  throw new Error(`cannot evaluate ${expr}`);
}

const hueDist = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

/** Choice N-pbi-3: "warm" = hue in [0, 70) or [330, 360) and saturation >= 20 %. */
export const isWarm = (h, s) => s >= 20 && (h < 70 || h >= 330);

/**
 * Generate the 37-slot palette (+ focus and on_accent) for one background mode. `meta.warnings` is empty for ordinary brand
 * colours; it says when the primary is a grey, which has no hue to give to the neutrals.
 * @param {{primary:string, secondary:string, tertiary:string, mode?:'light'|'dark', accessibility?:string}} input
 */
export function generatePalette(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object with primary, secondary and tertiary');
  const { primary, secondary, tertiary, mode = 'light', accessibility = 'none' } = input;
  if (mode !== 'light' && mode !== 'dark') throw new TypeError(`mode must be light or dark, got ${mode}`);
  if (UNSUPPORTED_ACCESSIBILITY.includes(accessibility)) {
    throw new RangeError(`${accessibility}: the source gives qualitative guidance only; not implemented (SOURCE.md)`);
  }
  if (!ACCESSIBILITY_MODES.includes(accessibility)) throw new RangeError(`unknown accessibility mode ${accessibility}`);
  const brand = (name, value) => {
    try { return normHex(value); } catch { throw new TypeError(`${name} must be a hex colour such as #c96a3a, got ${value}`); }
  };
  const P = brand('primary', primary);
  const Sx = brand('secondary', secondary);
  const T = brand('tertiary', tertiary);
  const [hp, sp, lp] = hexToHsl(P);
  const [hs, ss, ls] = hexToHsl(Sx);
  const [ht, st, lt] = hexToHsl(T);
  const light = mode === 'light';
  const out = {};
  const rows = {};
  for (const r of ENGINE_ROWS) {
    if (r.mode !== mode && r.mode !== 'both') continue;
    rows[r.id] = r;
    const [h, s0, l0] = r.hue === 'primary' ? [hp, sp, lp] : [hs, ss, ls];
    out[r.id] = hslToHex(h, Math.min(100, evalExpr(r.s, s0)), evalExpr(r.l, l0));
  }
  if (light) out.white = '#ffffff';
  out.accent_500 = Sx;
  out.good = '#22c55e';
  out.bad = '#ef4444';
  out.warn = isWarm(hs, ss) ? Sx : '#f59e0b';

  // data colours (brand-anchored)
  const band = light ? [45, 65] : [55, 75];
  const finals = [[hs, ss, ls], [ht, st, lt]];
  const colours = [Sx, T];
  if (lp >= band[0] && lp <= band[1]) {
    colours.push(P);
    finals.push([hp, sp, lp]);
  } else {
    const target = light ? 50 : 55;
    colours.push(hslToHex(hp, sp, target));
    finals.push([hp, sp, target]);
  }
  const dh = ((((ht - hs + 540) % 360) + 360) % 360) - 180;
  const derived = [[hs + 40, ss, ls], [ht - 40, st, lt], [hs + dh / 2, (ss + st) / 2, (ls + lt) / 2], [hs + 120, ss - 15, ls], [ht + 120, st - 15, lt]];
  const shifts = [];
  derived.forEach(([h0, s0, l0], j) => {
    let h = ((h0 % 360) + 360) % 360;
    const s = Math.max(0, s0);
    const l = Math.min(band[1], Math.max(band[0], l0));
    let tries = 0;
    while (tries < 12 && finals.some((f) => hueDist(h, f[0]) < 25 && Math.abs(l - f[2]) < 10)) {
      h = (h + 30) % 360;
      tries += 1;
    }
    if (tries) shifts.push({ index: j + 3, shifts: tries });
    finals.push([h, s, l]);
    colours.push(hslToHex(h, s, l));
  });
  colours.forEach((c, i) => { out[`data_${i + 1}`] = c; });

  // filter pane (choices N-pbi-6)
  out.filter_bg = hslToHex(hp, evalExpr(rows.bg2.s, sp), evalExpr(rows.bg2.l, lp) + 1);
  out.filter_text = hslToHex(hp, evalExpr(rows.text_dark.s, sp), evalExpr(rows.text_dark.l, lp) - 4);
  out.filter_checkbox = out.bg2;
  out.outspace_text = hslToHex(hp, evalExpr(rows.text_secondary.s, sp), evalExpr(rows.text_secondary.l, lp) - 8);

  const adjustments = accessibility === 'none' ? [] : applyAccessibility(out, accessibility, light);
  for (const c of light ? ['accent_700', 'text_primary'] : ['accent_400', 'text_primary']) {
    if (Math.min(contrastRatio(out[c], out.bg2), contrastRatio(out[c], out.white)) >= 3) {
      out.focus = out[c];
      break;
    }
  }
  out.on_accent = contrastRatio('#ffffff', out.accent_500) >= contrastRatio(out.text_primary, out.accent_500) ? '#ffffff' : out.text_primary;
  // The source gives the neutrals fixed saturations and only the primary's hue; a grey has none and counts as hue 0 (N-pbi-13).
  const warnings = sp === 0 ? [`primary ${P} has no hue: backgrounds, text and borders are tinted with hue 0 (red). Pass a primary with a hue to choose the tint.`] : [];
  return { palette: out, meta: { data_hue_shifts: shifts, accessibility_adjustments: adjustments, warm_secondary: isWarm(hs, ss), warnings } };
}

function applyAccessibility(out, mode, light) {
  const data = Array.from({ length: 8 }, (_, i) => `data_${i + 1}`);
  if (mode === 'achromatopsia') {
    const changes = [];
    data.forEach((k, i) => {
      const [h, s] = hexToHsl(out[k]);
      const next = hslToHex(h, s, 25 + (i * 50) / 7);
      if (next !== out[k]) changes.push({ token: k, before: out[k], after: next });
      out[k] = next;
    });
    return changes;
  }
  let targets;
  if (mode === 'wcag-aa' || mode === 'wcag-aaa') {
    const t = mode === 'wcag-aa' ? 4.5 : 7;
    targets = [['text_primary', ['bg1'], t], ['text_secondary', ['bg1'], t]];
    targets.push(...data.map((k) => [k, ['bg1'], mode === 'wcag-aa' ? 3 : 4.5]), ...data.map((k) => [k, ['white'], 3]));
    targets.push(['border_primary', ['bg1'], 3]);
  } else {
    targets = ['text_black', 'text_primary', 'text_dark', 'text_secondary', 'text_muted'].map((k) => [k, ['bg1'], 7]);
    targets.push(...data.map((k) => [k, ['bg1', 'white'], 4.5]));
  }
  const changes = [];
  for (const [k, bgs, t] of targets) {
    const before = out[k];
    const next = adjustForContrast(before, bgs.map((b) => out[b]), t, light);
    if (next && next !== before) {
      out[k] = next;
      changes.push({ token: k, before, after: next, target: t });
    }
  }
  return changes;
}

/** CSS custom properties (name -> value) for a generated palette, matching pbi-theme.css names. */
export function paletteToCssVariables(palette) {
  const vars = {};
  for (const [k, v] of Object.entries(palette)) {
    if (k === 'on_accent') vars['--pbi-on-accent'] = v;
    else vars[`--pbi-${k.replace(/_/g, '-')}`] = v;
  }
  return vars;
}

/** Documented text-class sizes (visual-types.md) and the documented scale formula, for comparison. */
export const TEXT_CLASSES_PT = Object.freeze({
  callout: [21, 28, 24], largeLabel: [12, 14, 13], largeTitle: [12, 14, 13], 'Hero Section title': [36, 48, 42], 'Hero Section subtitle': [15, 18, 16],
  'Section Header': [13, 15, 14], 'Section Header Large': [18, 22, 20], 'Report Header title': [18, 22, 20], 'Report Header subtitle': [13, 15, 14],
  'Heading 1': [27, 34, 30], 'Heading 2': [22.5, 28, 25], 'Heading 3': [18, 22, 20], 'Heading 4': [15, 18, 16],
}); // columns: 1280x720, 1920x1080, 1440x1080

/** visual-types.md "Scale formula: size_new = size_base * (resolution_height / 720). Round to nearest 0.5pt." */
export const scaleByFormula = (base, height) => Math.round((base * height) / 720 * 2) / 2;
