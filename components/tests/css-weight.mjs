// Which of two CSS rules wins: how heavy a selector is, as browsers count it. For the tests of the kits' stylesheets, without a browser.
// Not read: strings with brackets in them, :nth-child(… of …), layers and !important.

/** The selectors of a list, split at the commas that stand in no bracket. */
export function selectorsOf(list) {
  const out = ['']; let depth = 0;
  for (const c of list) { depth += { '(': 1, '[': 1, ')': -1, ']': -1 }[c] ?? 0; if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c; }
  return out.map((s) => s.trim());
}

/** Above 0 when a is heavier than b. */
export const compareWeights = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** [ids, classes, types]. :is, :not and :has weigh as much as their heaviest argument, :where nothing. */
export function weightOf(selector) {
  let sum = [0, 0, 0]; let rest = ''; const add = (w) => { sum = sum.map((n, i) => n + w[i]); };
  for (let i = 0; i < selector.length; i += 1) {
    const open = /^:(is|not|has|where)\(/.exec(selector.slice(i)); if (!open) { rest += selector[i]; continue; }
    const from = i + open[0].length; let depth = 1; for (i = from; depth; i += 1) depth += { '(': 1, ')': -1 }[selector[i]] ?? 0;
    i -= 1; if (open[1] !== 'where') add(selectorsOf(selector.slice(from, i)).map(weightOf).sort(compareWeights).at(-1));
  }
  const count = (pattern) => { const n = rest.match(pattern)?.length ?? 0; rest = rest.replace(pattern, ' '); return n; };
  const [attributes, elements] = [count(/\[[^\]]*\]/g), count(/::[\w-]+/g)];
  add([count(/#[\w-]+/g), attributes + count(/[.:][\w-]+(\([^)]*\))?/g), elements + count(/[a-z][\w-]*/gi)]); return sum;
}

/** The rules of a sheet in their order, those inside @media too: { selector, body, order, weight }, one for each selector. */
export const rulesOf = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, list, body], order) => (list.trim().startsWith('@') ? [] : selectorsOf(list).map((selector) => ({ selector, body: body.trim(), order, weight: weightOf(selector) }))));
/** The one of two rules for the same element whose value counts. */
export const winner = (a, b) => ((compareWeights(a.weight, b.weight) || a.order - b.order) > 0 ? a : b);
