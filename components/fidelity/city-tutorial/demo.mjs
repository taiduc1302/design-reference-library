// Standalone demo: a neutral 1280 x 720 placeholder page with the tutorial mounted over it.
// Query parameters (used by the QA script): ?page=<key>&step=<n>&open=1
import { mountTutorial, TUTORIALS } from './city-tutorial.mjs';
import { DEMO_PAGES, placeholderRegions } from './fixtures.mjs';

const q = new URLSearchParams(location.search);
const frame = document.querySelector('#frame');
const canvas = document.querySelector('#canvas');
const overlay = document.querySelector('#overlay');
const pages = document.querySelector('#pages');
const openButton = document.querySelector('#open');
let page = Object.hasOwn(TUTORIALS, q.get('page')) ? q.get('page') : 'executive-summary';
let handle = null;

function fit() {
  frame.style.setProperty('--k', String(frame.clientWidth / 1280));
}

function drawPage() {
  canvas.replaceChildren();
  for (const r of placeholderRegions(page)) {
    const div = document.createElement('div');
    div.className = 'ctud-region';
    div.dataset.key = r.key;
    div.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    div.textContent = r.label;
    canvas.append(div);
  }
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ctud-trigger';
  trigger.textContent = 'Tutorial';
  trigger.hidden = !TUTORIALS[page].trigger; // 10 Year Overview has no Tutorial button upstream
  trigger.addEventListener('click', () => open(trigger));
  canvas.append(trigger);
  for (const b of pages.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.page === page));
}

function open(trigger, step = 1) {
  handle?.destroy();
  handle = mountTutorial(overlay, {
    page, step, trigger,
    targetsFor: (s) => (s.target ? canvas.querySelector(`.ctud-region[data-key='${s.target.key}']`) : null),
    onClose: () => { handle = null; },
  });
  window.__tutorial = handle;
}

for (const p of DEMO_PAGES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.page = p.key;
  b.textContent = p.label;
  b.addEventListener('click', () => { handle?.destroy(); handle = null; page = p.key; drawPage(); });
  pages.append(b);
}
openButton.addEventListener('click', () => open(openButton));
new ResizeObserver(fit).observe(frame);
fit();
drawPage();
if (q.get('open')) open(openButton, Number(q.get('step') ?? 1));
document.body.dataset.ready = '1';
