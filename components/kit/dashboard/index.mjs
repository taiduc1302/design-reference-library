/**
 * Dashboard kit — domain-neutral dashboard parts in the look of the City Sustainability Scorecard port.
 * Every item: render<Item>(input, opts) → markup string (pure, no DOM), mount<Item>(target, input, opts)
 * → { update, destroy }, an EXAMPLE_* input. The input is plain JSON; see README.md for the shapes.
 */
export { KitInputError, UPSTREAMS, CONTRAST_MODES, contrastRatio } from './kit-core.mjs';
export { renderStatCard, mountStatCard, EXAMPLE_STAT_CARD, STAT_CARD_ICONS, STAT_CARD_PALETTE, STAT_CARD_SIZE } from './stat-card.mjs';
export { renderPageHeader, mountPageHeader, EXAMPLE_PAGE_HEADER, PAGE_HEADER_PALETTE, PAGE_HEADER_SIZE, renderChartHeader, mountChartHeader, EXAMPLE_CHART_HEADER, CHART_HEADER_PALETTE, CHART_HEADER_PILLS, CHART_HEADER_SIZE } from './page-header.mjs';
export { renderToggle, mountToggle, EXAMPLE_TOGGLE, TOGGLE_SIZE, renderTileSlicer, mountTileSlicer, EXAMPLE_TILE_SLICER, TILE_ARTWORK, TILE_SLICER_SIZE } from './controls.mjs';
export { renderFilterPanel, renderFilterOverlay, mountFilterPanel, wireFilterPanel, readFilterValues, filterValues, EXAMPLE_FILTER_PANEL, FILTER_PANEL_SIZE, FILTER_GROUP_COLORS } from './filter-panel.mjs';
export { renderNotificationPanel, renderNotificationOverlay, mountNotificationPanel, EXAMPLE_NOTIFICATION_PANEL, NOTIFICATION_PANEL_SIZE, NOTIFICATION_ICONS, NOTIFICATION_TONES } from './notification-panel.mjs';
export { renderInsightPanel, mountInsightPanel, EXAMPLE_INSIGHT_PANEL, INSIGHT_PANEL_SIZE, INSIGHT_TONES } from './insight-panel.mjs';
export { renderDataTable, mountDataTable, tableView, nextTableState, formatNumber, EXAMPLE_DATA_TABLE, TABLE_LABELS } from './data-table.mjs';
export { renderBarList, mountBarList, barListRows, EXAMPLE_BAR_LIST } from './bar-list.mjs';
export { renderTracker, mountTracker, EXAMPLE_TRACKER } from './tracker.mjs';
export { renderStatusDot, mountStatusDot, EXAMPLE_STATUS_DOT, STATUS_SHAPES } from './status-dot.mjs';
export { renderProgressRing, mountProgressRing, formatShare, EXAMPLE_PROGRESS_RING } from './progress-ring.mjs';
export { renderTimeline, mountTimeline, EXAMPLE_TIMELINE } from './timeline.mjs';
export { renderEmptyState, mountEmptyState, EXAMPLE_EMPTY_STATE, EMPTY_STATE_ICONS } from './empty-state.mjs';
export { renderSkeleton, mountSkeleton, EXAMPLE_SKELETON, SKELETON_INPUTS } from './skeleton.mjs';
export { BLOCK_TONES } from './blocks.mjs';
export { renderReportShell, mountReportShell, SHELL_GEOMETRY, SHELL_NAV_ICONS, SHELL_OVERLAYS, STACK_DEFAULTS } from './report-shell.mjs';
export { KIT_RENDERERS, renderKitItem } from './items.mjs';
