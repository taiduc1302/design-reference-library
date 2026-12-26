// The World of Peaches - page 1 "Overview" (section 001_Overview), VF-05.
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Visual containers: src/Report/sections/001_Overview/visualContainers/* (abs boxes from report-layouts/peaches.json).
// Hidden by default and not rendered: 08000 Page 1 - Tutorial Guide, 09000 close icon (SOURCE.md D7).
import { overviewKpiInput, overviewTrend, continentalShare, overviewMapValues, P1_METRICS } from './peaches-data.mjs';
import { renderTrendChart, renderContinentalShare, buildTrendSvg } from './peaches-measures.mjs';
import { renderButtonSlicer, renderTileMap, sharedLayout } from './peaches-native.mjs';
import { renderPeachesKpiRow, computeKpiRowModel } from '../peaches-kpi-row/peaches-kpi-row.mjs';

export const OVERVIEW = {
  name: 'Overview',
  layout: {
    ...sharedLayout({ nav: [10.91, 132.27, 217.27, 210, '10000_pageNavigator (e7a85)'], howto: [11.08, 497.54, 217.85, 183.69, '07000_image (e1dda)'],
      year: [952, 53, 113, 43, 0, '06000_slicer (a64cf)'], region: [1087, 53, 163, 43, 1000, '05000_slicer (3820d)'] }),
    trend: { x: 280, y: 381.11, w: 565.56, h: 300, z: 2000, src: '03000_htmlContent (c77b3): Page 1 - 002 - Overview Trend Chart' },
    metric: { x: 515.08, y: 418.15, w: 319.38, h: 36.92, z: 3000, src: '02000_advancedSlicerVisual (c12ef): Page 1 - Metrics Slicer' },
    share: { x: 875, y: 373, w: 375, h: 296, z: 4000, src: '01000_htmlContent (ad44f): Page 1 - 003 - Continental Share' },
    map: { x: 883.38, y: 497.54, w: 359.08, h: 186.46, z: 5000, src: '00000_shapeMap (728d0): Page 1 - 004 - Map Value' },
    kpi: { x: 272.22, y: 141.11, w: 977.78, h: 210, z: 6000, src: '04000_htmlContent (7fd3a): Page 1 - 001 - KPI Row' },
  },
  compute(model, ctx, s) {
    const kpi = overviewKpiInput(model, ctx, s.metric, { sourceLabel: s.sourceLabel, heroImageUrl: s.heroImageUrl });
    return { kpi, kpiModel: computeKpiRowModel(kpi), trend: overviewTrend(model, ctx, s.metric, s.firstYear), share: continentalShare(model, ctx, s.metric), map: overviewMapValues(model, ctx, s.metric) };
  },
  visuals: {
    trend: (m, s, idp) => renderTrendChart(m.trend, { idPrefix: `${idp}-tc` }),
    metric: (m, s) => renderButtonSlicer({ label: 'Metric', field: 'metric', selected: s.metric, items: P1_METRICS.map((v) => ({ value: v, label: v })) }),
    share: (m) => renderContinentalShare(m.share),
    map: (m, s) => renderTileMap(m.map, { label: `${s.metric} by country, ${s.year ?? ''} (tile map placeholder)` }),
    kpi: (m, s, idp) => renderPeachesKpiRow(m.kpi, { idPrefix: `${idp}-kpi` }),
  },
  /** The trend chart's script reads the chart element's offset size: draw after layout. */
  afterRender(root, m, s, idp) {
    for (const el of root.querySelectorAll("[data-chart='trend']")) {
      const { svg, meta } = buildTrendSvg(m.trend, el.offsetWidth || 566, el.offsetHeight || 191, { idPrefix: `${idp}-tc` });
      el.querySelector('svg')?.remove();
      el.insertAdjacentHTML('beforeend', svg);
      el.__meta = meta;
    }
  },
};
