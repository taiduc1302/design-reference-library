// Glue between the City report shell (city-report.mjs) and the tutorial walkthrough (../city-tutorial/).
// In the report every page's "Tutorial" action button opens that page's bookmark-driven walkthrough.
// The tutorial host must be a SIBLING of the report target: the report re-renders its target with
// replaceChildren, and `.cty` is a size container (a fixed-position bottom sheet would be trapped in it).
//
//   <div style="position:relative;width:min(100%,1920px)">
//     <div id="report"></div>
//     <div id="tutorial-host" style="position:absolute;left:0;top:0;width:100%;aspect-ratio:16/9;pointer-events:none"></div>
//   </div>
//   const tutorial = createReportTutorial(reportEl, hostEl);
//   mountCityReport(reportEl, input, { onAction: tutorial.onAction });
import { mountTutorial } from '../city-tutorial/city-tutorial.mjs';

/** Report page name → tutorial page key (the 10 Year Overview has no Tutorial button upstream). */
export const TUTORIAL_PAGES = {
  'Executive Summary': 'executive-summary',
  Performance: 'performance',
  Ranking: 'ranking',
  'Temporal Analysis': 'temporal-analysis',
};

/** Tutorial step target key → the report's data-visual key that the step explains, per page. */
export const TUTORIAL_TARGETS = {
  'executive-summary': { 'filter-icon': 'filter', 'kpi-cards': 'livability', 'metric-tiles': 'tiles', 'view-toggle': 'toggle', 'page-navigator': 'nav' },
  performance: { 'filter-icon': 'filter', radar: 'radar', insight: 'insight', 'dimension-cards': 'dc-overall', 'page-navigator': 'nav' },
  ranking: { 'filter-icon': 'filter', 'ranking-bars': 'livabilityBars', 'rank-cards': 'livabilityRank', 'ranking-sections': 'livabilityIcon', 'page-navigator': 'nav' },
  'temporal-analysis': { 'filter-icon': 'filter', 'line-charts': 'tc-livability', 'trend-classification': 'tc-transit', 'overall-performance': 'insight', 'page-navigator': 'nav' },
};

export function createReportTutorial(reportTarget, host, options = {}) {
  let handle = null;
  const button = () => reportTarget.querySelector("[data-action='tutorial']");
  function open(pageName, step = 1) {
    const page = TUTORIAL_PAGES[pageName];
    if (!page || handle?.isOpen) return null;
    const targets = TUTORIAL_TARGETS[page] ?? {};
    const trigger = button();
    handle = mountTutorial(host, {
      page,
      step,
      trigger,
      targetsFor: (s) => (s.target && targets[s.target.key] ? reportTarget.querySelector(`[data-visual='${targets[s.target.key]}']`) : null),
      onClose: () => {
        handle = null;
        // New data redraws the report and with it the button: the focus goes back to the one that stands there now.
        const { activeElement, body } = reportTarget.ownerDocument;
        if (!trigger?.isConnected && (!activeElement || activeElement === body)) button()?.focus();
        options.onClose?.();
      },
      ...(options.tutorial ?? {}),
    });
    return handle;
  }
  return {
    /** Pass as `onAction` to mountCityReport / mountExecutiveSummary. */
    onAction(action, state) {
      if (action !== 'tutorial') return options.onAction?.(action, state);
      return open(state?.page ?? 'Executive Summary');
    },
    open,
    close() { handle?.close(); },
    get isOpen() { return Boolean(handle?.isOpen); },
    destroy() { handle?.destroy(); handle = null; },
  };
}
