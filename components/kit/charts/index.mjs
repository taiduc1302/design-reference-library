/**
 * Chart kit — domain-neutral charts in the visual styles of the source-based ports in components/fidelity/, and six chart
 * types of the kit's own (stacked bars, donut, waterfall, calendar, bullet, scatter) in the City colours.
 * Every chart: render<Chart>(data, options) → markup string (pure, no DOM), mount<Chart>(target, data, options)
 * → { update, destroy, finish } with tooltips/keyboard where the chart has data points, EXAMPLE_* inputs.
 * See README.md for data shapes, options, style presets, limits and the derivedFrom table.
 */
export { KitChartError, numberFormat, seriesData, describeSeries, chartId } from './core.mjs';
export { ASSISTED_SURFACES, assistedAxis } from './assisted.mjs';
export { renderLineChart, mountLineChart, EXAMPLE_LINE, LINE_STYLES, LINE_LIMITS, labelPlan, resolveAxis, CITY_SERIES_COLORS } from './line.mjs';
export { renderBarChart, mountBarChart, EXAMPLE_BAR, BAR_STYLES, BAR_LIMITS, CITY_COLUMN } from './bar.mjs';
export { renderStackedBarChart, mountStackedBarChart, EXAMPLE_STACKED_BAR, STACKED_STYLES, STACKED_LIMITS } from './stacked.mjs';
export { renderDonutChart, mountDonutChart, EXAMPLE_DONUT, DONUT_STYLES, DONUT_LIMITS } from './donut.mjs';
export { renderWaterfallChart, mountWaterfallChart, EXAMPLE_WATERFALL, WATERFALL_STYLES, WATERFALL_LIMITS } from './waterfall.mjs';
export { renderCalendarChart, mountCalendarChart, EXAMPLE_CALENDAR, CALENDAR_STYLES, CALENDAR_LIMITS } from './calendar.mjs';
export { renderBulletChart, mountBulletChart, EXAMPLE_BULLET, BULLET_STYLES, BULLET_LIMITS } from './bullet.mjs';
export { renderScatterChart, mountScatterChart, EXAMPLE_SCATTER, SCATTER_STYLES, SCATTER_LIMITS } from './scatter.mjs';
export { renderSparkline, mountSparkline, renderDeltaPill, mountDeltaPill, EXAMPLE_SPARKLINE, EXAMPLE_DELTA_PILL, SPARKLINE_STYLES, SPARKLINE_LIMITS, DELTA_PILL_STYLES } from './spark.mjs';
export { FERRY } from './ferry.mjs';
