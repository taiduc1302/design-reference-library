/**
 * Metric image picker - the selection logic of the City Sustainability Scorecard
 * measure "Field Parameter - Icon URL" (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, dax/03-field-parameters/Field-Parameter---Icon-URL.dax:
 *
 *   SWITCH(SELECTEDVALUE('Parameter'[Parameter Order]),
 *     0, _livability_photo, 1, _housing_photo, 2, _transit_photo, 3, _greenspace_photo, 4, _emissions_photo, BLANK())
 *
 * Only the selection is ported. The source returns hot-linked photographs (an R2
 * bucket and Unsplash; commented-out Iconify and inline-SVG variants) whose
 * rights are not stated: none of them is copied or requested. Callers pass their
 * own images; the default is this repository's original placeholder art below.
 */
import { safeImageUrl, svgDataUri } from './city-shared.mjs';

/** 'Parameter'[Parameter Order] 0-4 → metric (note: green space is 3 and emissions 4 in the field parameter). */
export const METRIC_PARAMETER_ORDER = Object.freeze(['livability', 'affordability', 'transit', 'greenSpace', 'emissions']);

const tile = (glyph) => svgDataUri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='#0A1628'/><g fill='none' stroke='#7FC8C8' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'>${glyph}</g></svg>`);

/** Original placeholder art (simple glyphs on the City navy; not from the source). */
export const METRIC_PLACEHOLDERS = Object.freeze({
  livability: tile("<path d='M14 48V30h8v18M26 48V18h10v30M40 48V26h10v22M10 48h44'/>"),
  affordability: tile("<path d='M14 30l18-14 18 14M19 27v21h26V27M28 48V37h8v11'/>"),
  transit: tile("<rect x='16' y='14' width='32' height='30' rx='5'/><path d='M16 32h32M24 44v5M40 44v5'/><circle cx='24' cy='38' r='1.5'/><circle cx='40' cy='38' r='1.5'/>"),
  greenSpace: tile("<circle cx='32' cy='26' r='12'/><path d='M32 38v12M24 50h16'/>"),
  emissions: tile("<path d='M12 50V34l10-6v6l10-6v6l10-6V18h8v32zM10 50h44'/><path d='M46 14c2-3 6-3 8-6'/>"),
});

/** The metric key for SELECTEDVALUE('Parameter'[Parameter Order]); null (BLANK) for no single selection or another value. */
export function metricForParameterOrder(order) {
  return Number.isInteger(order) && order >= 0 && order < METRIC_PARAMETER_ORDER.length ? METRIC_PARAMETER_ORDER[order] : null;
}

/**
 * The image URL the measure would return, taken from `images` (default: the placeholders).
 * A metric that `images` leaves out keeps its placeholder; give null for a metric without a picture.
 * Returns null where the measure returns BLANK() or where the caller's URL is not a safe
 * image URL (https, relative, or data:image/png|jpeg|webp|svg+xml). Throws a TypeError when `images` is no object.
 * @param {number|null|undefined} order  'Parameter'[Parameter Order] when exactly one metric is selected
 * @param {Partial<Record<'livability'|'affordability'|'transit'|'greenSpace'|'emissions', string|null>>|null} [images]
 */
export function selectMetricImage(order, images = METRIC_PLACEHOLDERS) {
  if (images !== null && (typeof images !== 'object' || Array.isArray(images))) throw new TypeError('images must be an object { metric: url }');
  const key = metricForParameterOrder(order);
  if (key === null) return null;
  const own = images?.[key];
  return own === undefined ? METRIC_PLACEHOLDERS[key] : safeImageUrl(own);
}
