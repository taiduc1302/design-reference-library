/**
 * Demo registry for examples/items.html and scripts/qa_kit_dashboard.py: every kit item mounted with the
 * fictional ferry data, in its base state and in stress states (long labels, 2 and 8 items, missing values,
 * negative deltas). `cell` is the preferred cell width in px (the grid shrinks cells on narrow screens).
 */
import { mountStatCard } from '../stat-card.mjs';
import { mountPageHeader, mountChartHeader } from '../page-header.mjs';
import { mountToggle, mountTileSlicer } from '../controls.mjs';
import { mountFilterPanel } from '../filter-panel.mjs';
import { mountNotificationPanel } from '../notification-panel.mjs';
import { mountInsightPanel } from '../insight-panel.mjs';
import { mountDataTable } from '../data-table.mjs';
import { mountBarList } from '../bar-list.mjs';
import { mountTracker } from '../tracker.mjs';
import { mountStatusDot } from '../status-dot.mjs';
import { mountProgressRing } from '../progress-ring.mjs';
import { mountTimeline } from '../timeline.mjs';
import { mountEmptyState } from '../empty-state.mjs';
import { mountSkeleton } from '../skeleton.mjs';
import * as F from './ferry.mjs';

const each = (mount, inputs, opts = {}) => Object.entries(inputs).map(([name, input]) => ({ name, mount: (target, extra = {}) => mount(target, input, { ...opts, ...extra }) }));

const DEMO_LIST = [
  { item: 'stat-card', title: 'Stat card with flip-up explanation', cell: 222, disclose: '.cty-card', reveal: '.cty-flip__tip',
    variants: [...each(mountStatCard, F.FERRY_STAT_CARDS), ...each(mountStatCard, F.FERRY_STAT_CARD_STRESS),
      { name: 'customPalette', mount: (t, extra = {}) => mountStatCard(t, F.FERRY_STAT_CARD_STRESS.negative, { palette: { good: '#1F6F5C', bad: '#B3541E', accent: '#24364F' }, ...extra }) }] },
  { item: 'page-header', title: 'Page header with context items', cell: 817, variants: each(mountPageHeader, F.FERRY_PAGE_HEADERS) },
  { item: 'chart-header', title: 'Chart header (pill, title with trend icon, delta line, subline)', cell: 560, variants: each(mountChartHeader, F.FERRY_CHART_HEADERS) },
  { item: 'toggle', title: 'Toggle group', cell: 220, variants: each(mountToggle, F.FERRY_TOGGLES) },
  { item: 'tile-slicer', title: 'Tile slicer', cell: 369, variants: each(mountTileSlicer, F.FERRY_TILES) },
  { item: 'filter-panel', title: 'Filter panel (single and multiple choice, Clear, Apply)', cell: 234, variants: each(mountFilterPanel, F.FERRY_FILTERS) },
  { item: 'data-table', title: 'Data table (sort, filter, pages, selection; a card per row in a narrow container)', cell: 620, variants: each(mountDataTable, F.FERRY_TABLES) },
  { item: 'insight-panel', title: 'Insight panel (text with highlighted values and an explanation)', cell: 471, variants: each(mountInsightPanel, F.FERRY_INSIGHTS) },
  { item: 'notification-panel', title: 'Notification panel', cell: 280,
    variants: [...each(mountNotificationPanel, F.FERRY_NOTICES), { name: 'autoHeight', mount: (t, extra = {}) => mountNotificationPanel(t, F.FERRY_NOTICES.titlesOnly, { height: 'auto', ...extra }) }] },
  { item: 'bar-list', title: 'Bar list', cell: 340, variants: each(mountBarList, F.FERRY_BAR_LISTS) },
  { item: 'status-dot', title: 'Status dot, alone and as a list', cell: 340, variants: each(mountStatusDot, F.FERRY_STATUSES) },
  { item: 'tracker', title: 'Tracker: one mark per day with its state', cell: 420, variants: each(mountTracker, F.FERRY_TRACKERS) },
  { item: 'progress-ring', title: 'Progress ring', cell: 300, variants: each(mountProgressRing, F.FERRY_RINGS) },
  { item: 'timeline', title: 'Timeline', cell: 400, variants: each(mountTimeline, F.FERRY_TIMELINES) },
  { item: 'empty-state', title: 'Empty state', cell: 340, variants: each(mountEmptyState, F.FERRY_EMPTY_STATES) },
  { item: 'skeleton', title: 'Skeleton: the shape of an item while its data is loading', cell: 340,
    variants: [...Object.keys(F.FERRY_SKELETONS).map((item) => ({ name: item, mount: (t, extra = {}) => mountSkeleton(t, { item }, extra) })),
      { name: 'block', mount: (t, extra = {}) => mountSkeleton(t, { item: 'block', height: 225, label: 'Loading the chart' }, extra) }] },
];
const MOUNT = { 'stat-card': mountStatCard, 'chart-header': mountChartHeader, 'insight-panel': mountInsightPanel, 'notification-panel': mountNotificationPanel, 'tile-slicer': mountTileSlicer };
/** `contrast`: one more state per item, shown only with ?contrast=aa — every colour role in every place it can stand. */
export const DEMOS = DEMO_LIST.map((d) => ({ ...d, contrast: MOUNT[d.item] ? each(MOUNT[d.item], { everyTone: F.FERRY_TONES[d.item] }) : [] }));
