/** Example inputs, one per item, and a whole page for the report shell (fictional Harbourline Ferry Network). */
import { ferryDashboard } from './examples/ferry.mjs';

export { EXAMPLE_STAT_CARD, EXAMPLE_PAGE_HEADER, EXAMPLE_CHART_HEADER, EXAMPLE_TOGGLE, EXAMPLE_TILE_SLICER, EXAMPLE_FILTER_PANEL, EXAMPLE_NOTIFICATION_PANEL, EXAMPLE_INSIGHT_PANEL, EXAMPLE_DATA_TABLE, EXAMPLE_BAR_LIST, EXAMPLE_STATUS_DOT, EXAMPLE_TRACKER, EXAMPLE_PROGRESS_RING, EXAMPLE_TIMELINE, EXAMPLE_EMPTY_STATE, EXAMPLE_SKELETON } from './index.mjs';
export const EXAMPLE_REPORT_SHELL = Object.freeze(ferryDashboard());
