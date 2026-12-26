/**
 * Demo fixtures for the City tutorial adaptation: a neutral 1280 x 720 placeholder page (no upstream
 * artwork, no data). Region boxes are the report's own container positions (report-layouts/city.json),
 * labelled generically so the arrows have something to point at.
 */
import { TUTORIALS } from './city-tutorial.mjs';

/** Pages in report order; "ten-year-overview" is not reachable in the report (SOURCE.md N4). */
export const DEMO_PAGES = Object.freeze([
  Object.freeze({ key: 'executive-summary', label: 'Executive Summary' }),
  Object.freeze({ key: 'performance', label: 'Performance' }),
  Object.freeze({ key: 'ranking', label: 'Ranking' }),
  Object.freeze({ key: 'temporal-analysis', label: 'Temporal Analysis' }),
  Object.freeze({ key: 'ten-year-overview', label: '10 Year Overview (unreachable upstream)' }),
]);

/** Frame regions shared by every City page (sidebar panel, page header container). */
export const PLACEHOLDER_FRAME = Object.freeze([
  Object.freeze({ key: 'sidebar', label: 'Sidebar', x: 0, y: 0, w: 197, h: 720 }),
  Object.freeze({ key: 'header', label: 'Page header', x: 266, y: 17, w: 817, h: 63 }),
]);

/** Placeholder regions for a page: the frame plus every step target, de-duplicated by key. */
export function placeholderRegions(page) {
  const t = TUTORIALS[page];
  if (!t) throw new RangeError(`unknown page ${page}`);
  const seen = new Set();
  const targets = [];
  for (const s of t.steps) {
    if (!s.target || seen.has(s.target.key)) continue;
    seen.add(s.target.key);
    targets.push({ key: s.target.key, label: s.target.label, x: s.target.x, y: s.target.y, w: s.target.w, h: s.target.h });
  }
  return [...PLACEHOLDER_FRAME, ...targets];
}

/** Every (page, step) pair the QA renders. */
export const ALL_STEPS = Object.freeze(Object.values(TUTORIALS).flatMap((t) => t.steps.map((s) => Object.freeze({ page: t.key, step: s.n, measure: s.measure }))));
