import { entryProblems, groupByFidelity, statusLine, dimensionLabel, cssUrl, cropBackground, safeHref } from './fidelity-model.mjs';

const CATALOG = '../catalog/visual-fidelity/patterns.json';
const el = (tag, text, cls) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; if (cls) x.className = cls; return x; };
const link = (label, value) => { const href = safeHref(value); if (!href) return el('span', label); const a = el('a', label); a.href = href; return a; };
const pill = (text, kind) => { const p = el('span', text, 'pill'); p.dataset.state = text; if (kind) p.dataset.kind = kind; return p; };

/** Live adaptations by catalog id. Each returns a DOM node. */
const LIVE = {
  async 'peaches-kpi-row'() {
    const [{ mountPeachesKpiRow }, { BASE_INPUT }] = await Promise.all([
      import('../components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs'),
      import('../components/fidelity/peaches-kpi-row/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host');
    mountPeachesKpiRow(host, BASE_INPUT, { idPrefix: 'gallery-wop' });
    return host;
  },
  async 'peaches-trade-tower'() {
    const [{ mountTradeTower }, { BASE_TOWER }] = await Promise.all([
      import('../components/fidelity/peaches-trade-tower/peaches-trade-tower.mjs'),
      import('../components/fidelity/peaches-trade-tower/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    mountTradeTower(host, BASE_TOWER, { idPrefix: 'gallery-wtt' });
    return host;
  },
  async 'peaches-report-pages'() {
    const [{ mountPeachesDashboard }, { REPLICA }] = await Promise.all([
      import('../components/fidelity/peaches-dashboard/peaches-dashboard.mjs'),
      import('../components/fidelity/peaches-dashboard/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host live-host--wide');
    mountPeachesDashboard(host, { ...REPLICA, page: 'Overview' });
    return host;
  },
  async 'city-executive-summary'() {
    const [{ mountExecutiveSummary }, { BASE }] = await Promise.all([
      import('../components/fidelity/city-dashboard/city-dashboard.mjs'),
      import('../components/fidelity/city-dashboard/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host live-host--wide');
    mountExecutiveSummary(host, BASE, { idPrefix: 'gallery-ces' }); // the City report below is on the same page
    return host;
  },
  async 'assisted-report'() {
    const host = el('div', undefined, 'live-host live-host--frame');
    const frame = document.createElement('iframe');
    frame.src = '../components/fidelity/assisted-report/demo.html';
    frame.title = 'Assisted Report adaptation (live demo, fictional data)';
    frame.loading = 'lazy';
    frame.style.cssText = 'width:100%;height:720px;border:0;border-radius:8px;background:#030303';
    host.append(frame);
    return host;
  },
  async 'city-report-pages'() {
    const [{ mountCityReport }, { REPORT_STATES }] = await Promise.all([
      import('../components/fidelity/city-dashboard/city-report.mjs'),
      import('../components/fidelity/city-dashboard/report-fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host live-host--wide');
    mountCityReport(host, REPORT_STATES.temporal);
    return host;
  },
  async 'city-tutorial'() {
    const [{ mountTutorial }, { placeholderRegions }] = await Promise.all([
      import('../components/fidelity/city-tutorial/city-tutorial.mjs'), import('../components/fidelity/city-tutorial/fixtures.mjs')]);
    const wrap = el('div', undefined, 'live-host');
    wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#F3F5F8;-webkit-text-size-adjust:100%;text-size-adjust:100%'; // a drawing of the page: its letters shrink and grow with it
    const page = el('div');
    page.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:0 0';
    for (const r of placeholderRegions('temporal-analysis')) {
      const box = el('div', r.label);
      box.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;box-sizing:border-box;border:1px dashed #B8C3CF;border-radius:10px;background:#E9EDF2;font:500 13px/1.3 system-ui,sans-serif;color:#4D5D6E;padding:8px`;
      page.append(box);
    }
    const host = el('div');
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    wrap.append(page, host);
    const button = el('button', 'Open tutorial', 'live-button');
    button.type = 'button';
    let handle = null;
    const open = (options) => { handle?.destroy(); handle = mountTutorial(host, { page: 'temporal-analysis', trigger: button, ...options }); };
    button.addEventListener('click', () => open({ step: 1 }));
    new ResizeObserver(() => { page.style.transform = `scale(${wrap.clientWidth / 1280})`; }).observe(wrap);
    // Shown at step 3 (the author screenshot's step) without taking focus, and at every width inside its frame: below 1000 px the port is a sheet over the whole window, which only the reader opens.
    queueMicrotask(() => open({ step: 3, focus: false, layout: 'canvas' }));
    const outer = el('div');
    outer.append(button, wrap);
    return outer;
  },
  async 'peaches-tutorial'() {
    const { mountTutorialGuide } = await import('../components/fidelity/peaches-tutorial/peaches-tutorial.mjs');
    const host = el('div', undefined, 'live-host live-host--wide');
    host.style.cssText = 'position:relative;height:600px;background:#F5F5F4;overflow:hidden';
    const slot = el('div');
    const wrap = el('div');
    wrap.append(slot, host);
    mountTutorialGuide(host, 'overview', { triggerHost: slot, idPrefix: 'gallery-wpt', open: false });
    return wrap;
  },
  async 'city-ranking-cells'() {
    const [{ mountRankingCell }, { RANKING_ROWS }] = await Promise.all([
      import('../components/fidelity/city-ranking-cells/city-ranking-cells.mjs'), import('../components/fidelity/city-ranking-cells/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const row of RANKING_ROWS.slice(0, 4)) {
      const line = el('div'); line.style.cssText = 'display:flex;gap:8px;align-items:center';
      for (const kind of ['sparkline', 'yoy', 'gap']) { const cell = el('div'); mountRankingCell(cell, kind, row); line.append(cell); }
      host.append(line);
    }
    return host;
  },
  async 'peaches-test-donut'() {
    const [{ mountTestDonut }, { DONUT_BASE }] = await Promise.all([
      import('../components/fidelity/peaches-test-donut/peaches-test-donut.mjs'), import('../components/fidelity/peaches-test-donut/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    mountTestDonut(host, DONUT_BASE, { idPrefix: 'gallery-wtd' });
    return host;
  },
  async 'with-without-toggle'() {
    const [{ mountWithWithoutToggle }, { BASE_INPUT }] = await Promise.all([
      import('../components/concepts/with-without-toggle/with-without-toggle.mjs'),
      import('../components/concepts/with-without-toggle/fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host');
    mountWithWithoutToggle(host, BASE_INPUT, { idPrefix: 'gallery-wwt', headingLevel: 3 });
    return host;
  },
  async 'city-peak-card'() {
    const [{ mountPeakCard }, { BASE_PEAK_CARDS }] = await Promise.all([
      import('../components/fidelity/city-peak-card/city-peak-card.mjs'), import('../components/fidelity/city-peak-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:184px;height:213px';
    mountPeakCard(host, BASE_PEAK_CARDS[0], { idPrefix: 'gallery-cpk' });
    return host;
  },
  async 'city-yoy-pill'() {
    const [{ mountYoyPill }, { PILL_STATES }] = await Promise.all([
      import('../components/fidelity/city-yoy-pill/city-yoy-pill.mjs'), import('../components/fidelity/city-yoy-pill/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const key of ['first', 'good', 'neutral', 'bad']) { const cell = el('div'); mountYoyPill(cell, PILL_STATES[key]); host.append(cell); }
    return host;
  },
  async 'city-trend-sparkline'() {
    const [{ mountSparkline }, { SPARK_ROWS }] = await Promise.all([
      import('../components/fidelity/city-trend-sparkline/city-trend-sparkline.mjs'), import('../components/fidelity/city-trend-sparkline/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const row of SPARK_ROWS) { const cell = el('div'); mountSparkline(cell, row); host.append(cell); }
    return host;
  },
  async 'city-notifications-panel'() {
    const [{ mountInsightsPanel }, { INSIGHTS_STATES }] = await Promise.all([
      import('../components/fidelity/city-notifications-panel/city-notifications-panel.mjs'), import('../components/fidelity/city-notifications-panel/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    mountInsightsPanel(host, INSIGHTS_STATES.three, { idPrefix: 'gallery-cnp' });
    return host;
  },
  async 'city-radar'() {
    const [{ mountRadar }, { BASE_RADAR }] = await Promise.all([
      import('../components/fidelity/city-radar/city-radar.mjs'), import('../components/fidelity/city-radar/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host');
    host.style.cssText = 'width:min(100%,515px);aspect-ratio:515/508';
    mountRadar(host, BASE_RADAR, { idPrefix: 'gallery-crd' });
    return host;
  },
  async 'city-performance-insight'() {
    const [{ mountPerformanceInsight }, { BASE_INSIGHT }] = await Promise.all([
      import('../components/fidelity/city-performance-insight/city-performance-insight.mjs'), import('../components/fidelity/city-performance-insight/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host');
    mountPerformanceInsight(host, BASE_INSIGHT);
    return host;
  },
  async 'city-dimension-card'() {
    const [{ mountDimensionCard }, { BASE_CARDS }] = await Promise.all([
      import('../components/fidelity/city-dimension-card/city-dimension-card.mjs'), import('../components/fidelity/city-dimension-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:222px;height:191px';
    mountDimensionCard(host, BASE_CARDS[0], { idPrefix: 'gallery-cdc' });
    return host;
  },
  async 'city-rank-card'() {
    const [{ mountRankCard }, { BASE_RANK_CARDS }] = await Promise.all([
      import('../components/fidelity/city-rank-card/city-rank-card.mjs'), import('../components/fidelity/city-rank-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:180px;height:184px;overflow:hidden';
    mountRankCard(host, BASE_RANK_CARDS[0], { idPrefix: 'gallery-crk' });
    return host;
  },
};

function figure(title, body, caption) {
  const fig = el('figure', undefined, 'panel');
  fig.append(el('figcaption', title, 'panel-title'), body);
  if (caption) fig.append(el('p', caption, 'panel-note'));
  return fig;
}

function originalPreview(entry) {
  const preview = entry.original_preview;
  if (preview?.kind === 'THIRD_PARTY_SITE_NOT_CAPTURED') {
    const note = el('p', 'No capture of the reference site is stored or shown (no licence). ', 'panel-note');
    note.append(link('Visit the site', preview.site_url));
    return figure('Reference (not reproduced)', note, preview.note);
  }
  if (preview?.kind === 'LOCAL_UPSTREAM_RENDER') {
    return evidenceImage('Upstream page, rendered locally', preview.image, preview.alt, preview.note);
  }
  if (!preview?.url || !preview.image_px) {
    // No author screenshot shows this pattern: the DAX reconstruction is the only original rendering.
    return figure("Author's published preview", el('p', 'No author screenshot of this pattern; see the paired DAX reconstruction in the evidence.', 'panel-note'), preview?.note);
  }
  const box = el('div', undefined, 'crop');
  const geometry = cropBackground(preview.image_px, preview.crop_box_px);
  box.style.setProperty('--ratio', geometry.aspectRatio);
  const button = el('button', 'Load author screenshot from GitHub (pinned commit)', 'load');
  button.type = 'button';
  button.addEventListener('click', () => {
    const url = safeHref(preview.url);
    if (!url) return;
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', `${entry.name}: author's published screenshot, cropped`);
    Object.assign(box.style, { backgroundImage: cssUrl(url), backgroundSize: geometry.backgroundSize, backgroundPosition: geometry.backgroundPosition });
    button.remove();
  });
  box.append(button);
  return figure("Author's published preview", box, preview.note);
}

function evidenceImage(title, path, alt, caption) {
  const img = el('img');
  img.src = safeHref(path) ?? '';
  img.alt = alt;
  img.loading = 'lazy';
  return figure(title, img, caption);
}

async function renderPort(entry) {
  const card = el('article', undefined, 'port');
  card.setAttribute('aria-labelledby', `port-${entry.id}`);
  const head = el('header', undefined, 'port-head');
  const h = el('h2', entry.name); h.id = `port-${entry.id}`;
  const pills = el('p', undefined, 'pills');
  pills.append(pill(entry.fidelity_status), pill(`QA: ${entry.qa_status}`, 'qa'), pill(`Review: ${entry.reviewer_verdict}`, 'review'));
  head.append(el('p', entry.vf_item, 'eyebrow'), h, pills);

  const s = entry.source;
  const src = el('p', undefined, 'source');
  if (entry.fidelity_status === 'ORIGINAL_CONCEPT') {
    src.append('Idea observed at ', link(s.reference_url, s.reference_url), ` on ${s.observed_on} · licence: ${s.license} · `, link('visitor notes', s.notes));
  } else {
    src.append('Source: ', link(`${s.repository} @ ${s.commit.slice(0, 7)}`, `https://github.com/${s.repository}/tree/${s.commit}`), ` · ${s.license} · ${s.copyright} · `);
    s.paths.forEach((path, i) => { if (i) src.append(', '); src.append(link(path.split('/').pop(), `https://github.com/${s.repository}/blob/${s.commit}/${path}`)); });
  }

  const panels = el('div', undefined, 'panels');
  panels.append(originalPreview(entry));
  if (entry.evidence.upstream_render) panels.append(evidenceImage('Upstream markup, synthetic data', entry.evidence.upstream_render, `${entry.name}: upstream markup rendered with synthetic data`, entry.upstream_reconstruction?.method));
  const liveFactory = LIVE[entry.id];
  if (liveFactory) {
    try { panels.append(figure(entry.fidelity_status === 'ORIGINAL_CONCEPT' ? 'Original concept (live)' : 'Adaptation (live)', await liveFactory(), entry.live_hint ?? 'Hover, focus or tap a tile for its explanation.')); }
    catch (error) { panels.append(figure('Adaptation (live)', el('p', `Could not load the live component: ${error.message}`, 'error'))); }
  }

  const details = el('div', undefined, 'details');
  const cmp = el('details'); cmp.append(el('summary', 'Comparison by dimension'));
  const dl = el('dl', undefined, 'cmp');
  for (const [k, v] of Object.entries(entry.comparison)) { const row = el('div'); row.append(el('dt', dimensionLabel(k)), el('dd', v)); dl.append(row); }
  cmp.append(dl);

  const dev = el('details'); dev.append(el('summary', `Deviations (${entry.deviations.length}; ${entry.deviations.filter((d) => d.material).length} material)`));
  const table = el('table'); const thead = el('thead'); const tr = el('tr');
  for (const t of ['ID', 'Material', 'Change', 'Reason', 'Reviewer']) tr.append(el('th', t));
  thead.append(tr); table.append(thead);
  const tbody = el('tbody');
  for (const d of entry.deviations) { const row = el('tr'); for (const v of [d.id, d.material ? 'Yes' : 'No', d.summary, d.reason, d.reviewer_acceptance]) row.append(el('td', v)); tbody.append(row); }
  table.append(tbody); dev.append(table);

  const ev = el('details'); ev.append(el('summary', 'Evidence, observations and checks not run'));
  const evList = el('ul');
  for (const path of [entry.evidence.report, ...(entry.evidence.reports ?? []), ...entry.evidence.paired_images, ...entry.evidence.viewport_images].filter(Boolean)) { const li = el('li'); li.append(link(path.split('/').pop(), path)); evList.append(li); }
  ev.append(el('p', entry.evidence.image_layout), evList, el('h3', 'Source observations'));
  const obs = el('ul'); for (const o of entry.source_observations ?? []) obs.append(el('li', o)); ev.append(obs, el('h3', 'NOT_RUN'));
  const nr = el('ul'); for (const n of entry.not_run) nr.append(el('li', n)); ev.append(nr);

  const actions = el('p', undefined, 'actions');
  if (entry.adaptation.demo) actions.append(link('Open demo', entry.adaptation.demo), ' · ');
  actions.append(link(entry.fidelity_status === 'ORIGINAL_CONCEPT' ? 'Notes (NOTES.md)' : 'Provenance (SOURCE.md)', entry.adaptation.provenance));
  if (s.license_copy) actions.append(' · ', link('Licence copy', s.license_copy));
  details.append(cmp, dev, ev, actions);
  card.append(head, src, panels, details);
  return card;
}

async function load() {
  const status = document.getElementById('status');
  const report = (text) => { const box = document.getElementById('errors'); box.hidden = false; box.append(el('p', text)); };
  let catalog;
  try {
    const res = await fetch(CATALOG, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    catalog = await res.json();
  } catch (error) {
    status.textContent = 'Catalog unavailable.';
    report(`Could not load ${CATALOG} (${error.message}). Serve the repository over HTTP: python -m http.server 8765`);
    return;
  }
  // An entry that cannot be drawn is named; the others are shown.
  const shown = [];
  const attempt = async (entry, draw) => { try { await draw(); shown.push(entry); } catch (error) { report(`${entry.id} could not be drawn (${error.message}).`); } };
  try {
    const problems = catalog.entries.flatMap(entryProblems);
    if (problems.length) report(`Catalog problems: ${problems.join('; ')}`);
    const groups = groupByFidelity(catalog.entries);
    const ports = document.getElementById('ports');
    for (const state of ['SOURCE_FAITHFUL', 'SOURCE_ADAPTATION_PENDING', 'ORIGINAL_CONCEPT']) {
      for (const entry of groups.get(state)) await attempt(entry, async () => ports.append(await renderPort(entry)));
    }
    const legacy = document.getElementById('legacy');
    for (const entry of groups.get('LEGACY_GENERIC')) {
      await attempt(entry, () => {
        const li = el('li');
        li.append(link(entry.name, entry.adaptation.demo), ' ', pill('LEGACY_GENERIC'), ' ', el('span', entry.note, 'muted'));
        legacy.append(li);
      });
    }
    status.textContent = statusLine(shown, catalog.updated_on);
  } catch (error) {
    status.textContent = 'Catalog not readable.';
    report(`${CATALOG} was loaded, but its content is not as expected (${error.message}).`);
  }
}

load();
