/**
 * City Performance Insight - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measure "Page 2 - Insight -
 * Performance Analysis" (dax/14-helpers/Page-2---Insight---Performance-Analysis.dax):
 * a two-paragraph narrative with a blue left rule above the radar.
 */
import { CITY_SOURCE, escapeHtml, formatDax, requireInput, requireNumber, requireText, scaleWarnings, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze(['dax/14-helpers/Page-2---Insight---Performance-Analysis.dax']),
  /** Visual container "17000_Insight Card" on page "Performance" (471.1 x 210). */
  referenceSize: Object.freeze({ width: 471, height: 210 }),
});

/** SWITCH(TRUE(), MaxScore = …) / (MinScore = …) phrases, in the measure's order. */
const ORDER = Object.freeze(['livability', 'affordability', 'transit', 'greenSpace', 'emissions']);
export const STRONG_PHRASES = Object.freeze({ livability: 'livability', affordability: 'housing affordability', transit: 'transit infrastructure', greenSpace: 'green space coverage', emissions: 'emissions control' });
export const WEAK_PHRASES = Object.freeze({ livability: 'livability', affordability: 'housing affordability', transit: 'transit quality', greenSpace: 'green space availability', emissions: 'emissions management' });

/**
 * @param {object} input
 * @param {string|null} [input.city]  SELECTEDVALUE(City, "No City")
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.scores  0 to 100; the measure checks no range
 * @returns {object} the measure VARs, the formatted strings, and `warnings`: a sentence when a score is outside 0 to 100, which the
 *   source prints as it is. Never printed.
 */
export function computePerformanceInsightModel(input) {
  requireInput(input);
  const SelectedCityName = input.city == null ? 'No City' : requireText(input.city, 'city');
  const s = Object.fromEntries(ORDER.map((d) => [d, requireNumber(input.scores?.[d], `scores.${d}`)]));
  const MaxScore = Math.max(...ORDER.map((d) => s[d]));
  const MinScore = Math.min(...ORDER.map((d) => s[d]));
  const strongest = ORDER.find((d) => s[d] === MaxScore);
  const weakest = ORDER.find((d) => s[d] === MinScore);
  const AvgScore = (s.livability + s.affordability + s.transit + s.greenSpace + s.emissions) / 5;
  const Variancee = ORDER.reduce((sum, d) => sum + (s[d] - AvgScore) ** 2, 0) / 5;
  const IsBalanced = Variancee < 200;
  const OverallCategory = AvgScore >= 70 ? 'strong' : AvgScore >= 50 ? 'moderate' : 'developing';
  const DimensionsAboveAvg = ORDER.filter((d) => s[d] > AvgScore).length;
  return {
    SelectedCityName, MaxScore, MinScore, AvgScore, Variancee, IsBalanced, OverallCategory, DimensionsAboveAvg,
    StrongestDimension: STRONG_PHRASES[strongest], WeakestDimension: WEAK_PHRASES[weakest],
    maxText: formatDax(MaxScore, '0.0'), minText: formatDax(MinScore, '0.0'),
    warnings: scaleWarnings(ORDER.map((d) => [`scores.${d}`, s[d]])),
  };
}

export function renderPerformanceInsight(input) {
  const m = computePerformanceInsightModel(input);
  const e = escapeHtml;
  return '<section class="cpi"><div class="cpi-box">'
    + `<h3 class="cpi-head">${e(m.SelectedCityName)} demonstrates ${e(m.OverallCategory)} urban performance </h3>`
    + '<p class="cpi-text">'
    + `Excels in <span class="cpi-em">${e(m.StrongestDimension)}</span> (${e(m.maxText)}%), `
    + `while <span class="cpi-em">${e(m.WeakestDimension)}</span> (${e(m.minText)}%) `
    + 'presents the key development opportunity. '
    + (m.IsBalanced
      ? 'Performance is <span class="cpi-em" data-tone="good">well-balanced</span> across metrics.'
      : '<span class="cpi-em" data-tone="bad">Variance</span> suggests focused intervention potential.')
    + ` <span class="cpi-strong">${m.DimensionsAboveAvg}/5 dimensions</span> exceed baseline.`
    + '</p></div></section>';
}

export function mountPerformanceInsight(target, input) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const render = (data) => replaceWithHtml(target, renderPerformanceInsight(data));
  render(input);
  return { update: render, destroy() { target.replaceChildren(); } };
}
