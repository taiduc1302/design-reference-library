/**
 * One rule for every printed number in the library: half away from zero, decided on the decimal digits JavaScript prints
 * for the number. No dependencies, no DOM.
 *
 * A computed number often misses a half by the error of the computation: 0.285 * 100 is 28.499999999999996. Such a number
 * counts as the half. "Such" is a distance of at most a billionth of the last printed digit, or of two to four units in the
 * last binary place of the number where those are larger, and never more than a thousandth of the last printed digit. So
 * no number of up to fifteen digits is moved, unless it lies within that billionth.
 */

/** The digits of a number below 2 ** 53, before and after the decimal point, without an exponent. */
function digitsOf(size) {
  const [mantissa, exponent] = String(size).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  return exponent ? ['0', '0'.repeat(-exponent - 1) + whole + fraction] : [whole, fraction];
}

/** The rounded number times 10 ** decimals, as a whole number. */
function scaledWhole(size, decimals) {
  if (size >= 2 ** 53) return BigInt(size) * 10n ** BigInt(decimals); // a double of this size is a whole number
  const [whole, fraction] = digitsOf(size);
  const kept = BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0'));
  if (fraction.length <= decimals) return kept;
  const missing = Math.min(1e-3, Math.max(1e-9, size * 10 ** decimals * 2 ** -51));
  return Number(`0.${fraction.slice(decimals)}`) >= 0.5 - missing ? kept + 1n : kept;
}

/** ROUND(value, decimals): half away from zero. A number that is not finite comes back as it is. */
export function roundHalfAway(value, decimals = 0) {
  const size = Math.abs(value);
  if (!(size < 2 ** 53)) return Number(value);
  return Math.sign(value) * Number(`${scaledWhole(size, Number(decimals))}e-${decimals}`);
}

/**
 * The size of a number, rounded and with exactly `decimals` digits after the point: fixedDigits(-2.675, 2) is "2.68". The
 * sign is left to the caller, because reports differ on "-0.0". Unlike toFixed it never prints an exponent.
 */
export function fixedDigits(value, places = 0) {
  const size = Math.abs(value); const decimals = Number(places); // "2" from a form field counts as 2
  if (!Number.isFinite(size)) return String(size);
  const digits = String(scaledWhole(size, decimals)).padStart(decimals + 1, '0');
  return decimals === 0 ? digits : `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}
