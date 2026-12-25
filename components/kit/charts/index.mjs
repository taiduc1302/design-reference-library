/**
 * Chart kit — domain-neutral charts in the visual styles of the source-based ports in components/fidelity/.
 * Every chart: render<Chart>(data, options) → markup string (pure, no DOM), mount<Chart>(target, data, options)
 * → { update, destroy, finish } with tooltips/keyboard where the chart has data points, EXAMPLE_* inputs.
 * See README.md for data shapes, options, style presets, limits and the derivedFrom table.
 */
export { KitChartError, numberFormat, seriesData, describeSeries, chartId } from './core.mjs';
export { ASSISTED_SURFACES, assistedAxis } from './assisted.mjs';
export { renderLineChart, mountLineChart, EXAMPLE_LINE, LINE_STYLES, LINE_LIMITS, labelPlan, resolveAxis, CITY_SERIES_COLORS } from './line.mjs';
export { renderBarChart, mountBarChart, EXAMPLE_BAR, BAR_STYLES, BAR_LIMITS, CITY_COLUMN } from './bar.mjs';
export { renderSparkline, mountSparkline, renderDeltaPill, mountDeltaPill, EXAMPLE_SPARKLINE, EXAMPLE_DELTA_PILL, SPARKLINE_STYLES, SPARKLINE_LIMITS, DELTA_PILL_STYLES } from './spark.mjs';
export { FERRY } from './ferry.mjs';
