/** Pure helpers for the source-first fidelity gallery (testable in Node). */

export const FIDELITY_STATES = ['SOURCE_FAITHFUL', 'SOURCE_ADAPTATION_PENDING', 'ORIGINAL_CONCEPT', 'LEGACY_GENERIC'];
export const QA_STATES = ['PROTOTYPED', 'CODE_TESTED', 'VISUALLY_CHECKED', 'ADOPTED'];
const SHA = /^[0-9a-f]{40}$/;

/** Validate one catalog entry; returns a list of problems (empty when valid). */
export function entryProblems(entry) {
  const problems = [];
  if (!entry || typeof entry.id !== 'string' || !entry.id) return ['missing id'];
  if (!FIDELITY_STATES.includes(entry.fidelity_status)) problems.push(`${entry.id}: unknown fidelity_status ${entry.fidelity_status}`);
  if (!QA_STATES.includes(entry.qa_status)) problems.push(`${entry.id}: unknown qa_status ${entry.qa_status}`);
  const sourceBased = entry.fidelity_status === 'SOURCE_ADAPTATION_PENDING' || entry.fidelity_status === 'SOURCE_FAITHFUL';
  if (sourceBased) {
    const s = entry.source ?? {};
    if (!s.repository || !SHA.test(s.commit ?? '') || !Array.isArray(s.paths) || !s.paths.length) problems.push(`${entry.id}: source repository/commit/paths required`);
    if (!s.license || !s.copyright || !s.license_copy) problems.push(`${entry.id}: licence, copyright and licence copy required`);
    if (!entry.evidence?.paired_images?.length) problems.push(`${entry.id}: paired original/adaptation evidence required`);
    if (!Array.isArray(entry.deviations)) problems.push(`${entry.id}: deviations list required`);
    if (!Array.isArray(entry.not_run)) problems.push(`${entry.id}: not_run list required`);
    for (const key of ['typography', 'composition', 'hierarchy', 'spacing', 'palette', 'data_density', 'chart_style', 'interaction', 'motion']) {
      if (!entry.comparison?.[key]) problems.push(`${entry.id}: comparison.${key} required`);
    }
  }
  if (entry.fidelity_status === 'SOURCE_FAITHFUL') {
    if (entry.reviewer_verdict !== 'ACCEPTED') problems.push(`${entry.id}: SOURCE_FAITHFUL requires reviewer_verdict ACCEPTED`);
    for (const d of entry.deviations ?? []) {
      if (d.material && d.reviewer_acceptance !== 'ACCEPTED') problems.push(`${entry.id}: material deviation ${d.id} not accepted`);
    }
  }
  return problems;
}

export function groupByFidelity(entries) {
  const groups = new Map(FIDELITY_STATES.map((state) => [state, []]));
  for (const entry of entries) groups.get(entry?.fidelity_status)?.push(entry);
  return groups;
}

/** Line under the title. `shown` = the entries on the page, not all of the catalogue: one may be unknown or broken. */
export function statusLine(shown, updatedOn) {
  const legacy = shown.filter((entry) => entry.fidelity_status === 'LEGACY_GENERIC').length;
  return `${shown.length - legacy} source-based pattern(s), ${legacy} legacy demo(s) \u00b7 catalog updated ${updatedOn}`;
}

/** "data_density" as words. */
export const dimensionLabel = (key) => key.replaceAll('_', ' ');

/** An address as a CSS url("..."): a quote, a backslash or a line break in it cannot end the string. */
export const cssUrl = (href) => `url("${href.replace(/["\\\n\r\f]/g, encodeURIComponent)}")`;

/**
 * CSS background geometry that shows crop box [x0,y0,x1,y1] of an image of
 * size [w,h] filling a box with the crop's aspect ratio.
 */
export function cropBackground([w, h], [x0, y0, x1, y1]) {
  const cw = x1 - x0;
  const ch = y1 - y0;
  if (!(cw > 0 && ch > 0 && x1 <= w && y1 <= h && x0 >= 0 && y0 >= 0)) throw new RangeError('crop box outside image');
  const pct = (offset, free) => (free === 0 ? 0 : (offset / free) * 100);
  return {
    aspectRatio: `${cw} / ${ch}`,
    backgroundSize: `${((w / cw) * 100).toFixed(3)}% auto`,
    backgroundPosition: `${pct(x0, w - cw).toFixed(3)}% ${pct(y0, h - ch).toFixed(3)}%`,
  };
}

/** Only allow repository-relative paths and https URLs as links. */
export function safeHref(value, base = '../') {
  if (typeof value !== 'string' || !value) return null;
  if (/^https:\/\//.test(value)) return value;
  if (/^[\w./-]+$/.test(value) && !value.includes('..')) return base + value;
  return null;
}
