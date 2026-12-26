/**
 * Value-axis arithmetic of the kit (original code, no DOM). The ports bring their own axis rules; these functions cover
 * what they leave open: steps far below 1, and the axes of the kit's own chart types.
 */

/** Sizes the charts draw: outside of it sums and pixel positions overflow or underflow a double. */
export const MAGNITUDE = Object.freeze({ min: 1e-100, max: 1e100 });
export const drawable = (v) => v === 0 || (Math.abs(v) >= MAGNITUDE.min && Math.abs(v) <= MAGNITUDE.max);

/** v without the binary tail of a multiplication or division: 3 * 0.1 is 0.3. A double holds 15 decimal digits. Sums go through plus. */
export const tidy = (v) => (v === 0 ? 0 : Number(v.toPrecision(15)));

const decimalsOf = (v) => { const [m, e] = String(v).split('e'); return Math.max(0, (m.split('.')[1] ?? '').length - Number(e ?? 0)); };
/** a + b as on paper: with the decimals of the two numbers, so 0.1 + 0.2 is 0.3 and 12345678901.55 + 0.01 keeps every digit. Where a double cannot hold those decimals, 15 digits stay. */
export function plus(a, b) {
  const size = Math.max(Math.abs(a), Math.abs(b));
  let digits = Math.max(decimalsOf(a), decimalsOf(b));
  const least = 2 ** (Math.floor(Math.log2(size)) - 52); // the distance between two doubles of this size
  if (10 ** -digits <= 3 * least) digits = Math.max(0, 14 - Math.floor(Math.log10(size)));
  return digits > 100 || size === 0 ? a + b : Number((a + b).toFixed(digits)) + 0;
}

/** Two values that differ by floating-point noise only (0.1 + 0.2 and 0.3): the charts draw them at the same place. */
export const same = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-13;

/** Multiples of `step` from min to max, both included. The number of steps is counted first, so the loop always ends. */
export function ticksBetween(min, max, step) {
  const first = Math.ceil(min / step - 1e-6);
  const count = Math.floor(max / step + 1e-6) - first;
  if (!(step > 0) || !Number.isFinite(count) || count > 1000) return [];
  const out = [];
  for (let k = 0; k <= count; k++) { const v = tidy((first + k) * step); if (v !== out.at(-1)) out.push(v); }
  return out;
}

/** The smallest of 1, 2, 2.5, 5 × 10^k that covers `span` in at most `count` steps. */
export function niceStep(span, count) {
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw) + 1e-9);
  const f = raw / power;
  return tidy((f <= 1 + 1e-9 ? 1 : f <= 2 + 1e-9 ? 2 : f <= 2.5 + 1e-9 ? 2.5 : f <= 5 + 1e-9 ? 5 : 10) * power);
}

/**
 * Axis over lo…hi in at most `count` of the smallest nice steps, with ends on multiples of the step: { min, max, step, ticks }.
 * zero (default true) keeps 0 on the axis; min / max fix an end (then the end need not be a multiple of the step).
 */
export function niceAxis(lo, hi, { count = 5, zero = true, min, max } = {}) {
  let from = min ?? (zero ? Math.min(0, lo) : lo);
  let to = max ?? (zero ? Math.max(0, hi) : hi);
  if (same(from, to)) { // one value and no zero to measure it against: a tenth of it on both sides
    const pad = Math.abs(from) * 0.1 || 1;
    if (min === undefined && !(zero && from === 0)) from -= pad;
    if (max === undefined) to += pad;
    if (from === to) from -= pad; // both ends fixed at the same place
  }
  // The ends move outwards to multiples of the step, which can take one step too many: then the next wider step.
  for (let step = niceStep(to - from, count); ; step = niceStep(step * 1.01, 1)) {
    const a = min ?? tidy(Math.floor(from / step + 1e-9) * step);
    const b = max ?? tidy(Math.ceil(to / step - 1e-9) * step);
    if ((b - a) / step <= count + 1e-6) return { min: a, max: b, step, ticks: ticksBetween(a, b, step) };
  }
}
