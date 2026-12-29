/**
 * Dashboard kit — item registry: render any kit item by type name. Used by the report shell to fill a frame
 * from plain JSON (`{ item: { type, input, opts } }`) and by callers who keep whole pages as data.
 */
import { KitInputError } from './kit-core.mjs';
import { renderStatCard } from './stat-card.mjs';
import { renderPageHeader, renderChartHeader } from './page-header.mjs';
import { renderToggle, renderTileSlicer } from './controls.mjs';
import { renderFilterPanel } from './filter-panel.mjs';
import { renderNotificationPanel } from './notification-panel.mjs';
import { renderInsightPanel } from './insight-panel.mjs';
import { renderDataTable } from './data-table.mjs';
import { renderBarList } from './bar-list.mjs';
import { renderTracker } from './tracker.mjs';
import { renderStatusDot } from './status-dot.mjs';
import { renderProgressRing } from './progress-ring.mjs';
import { renderTimeline } from './timeline.mjs';
import { renderEmptyState } from './empty-state.mjs';
import { renderSkeleton } from './skeleton.mjs'; // draws the others by name: a circle of function imports, used only when called

/** type → render(input, opts). Every renderer accepts `opts.bare` (fragment for a shell frame). */
export const KIT_RENDERERS = Object.freeze({
  'stat-card': renderStatCard,
  'page-header': renderPageHeader,
  'chart-header': renderChartHeader,
  toggle: renderToggle,
  'tile-slicer': renderTileSlicer,
  'filter-panel': renderFilterPanel,
  'notification-panel': renderNotificationPanel,
  'insight-panel': renderInsightPanel,
  'data-table': renderDataTable,
  'bar-list': renderBarList,
  'status-dot': renderStatusDot,
  tracker: renderTracker,
  'progress-ring': renderProgressRing,
  timeline: renderTimeline,
  'empty-state': renderEmptyState,
  skeleton: renderSkeleton,
});

export function renderKitItem(type, input, opts = {}, path = 'item') {
  const render = Object.hasOwn(KIT_RENDERERS, type) ? KIT_RENDERERS[type] : null;
  if (!render) throw new KitInputError(`${path}.type`, `one of ${Object.keys(KIT_RENDERERS).join(', ')}`, type);
  return render(input, opts);
}
