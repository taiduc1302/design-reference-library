// Gallery page: mounts every case of cases.mjs. ?bare=1 gives every chart a fixed 440 px slot (QA: hostile CSS).
import * as kit from '../index.mjs';
import { CASES } from './cases.mjs';

const q = new URLSearchParams(location.search);
const main = document.querySelector('#gallery');
if (q.has('bare')) { main.classList.add('g-bare'); document.body.classList.add('g-bare-page'); }
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
let group = null;
let grid = null;
export const handles = [];
for (const c of CASES) {
  if (c.group !== group) {
    group = c.group;
    const section = el('section', 'g-group');
    section.append(el('h2', '', c.group));
    grid = el('div', 'g-grid');
    section.append(grid);
    main.append(section);
  }
  const card = el('article', 'g-card');
  card.dataset.case = c.id;
  const meta = el('p', '');
  const code = el('code', '', `${c.chart} · style "${c.style}"`);
  meta.append(code, c.note ? ` — ${c.note}` : '');
  const slot = el('div', 'g-slot'); if (c.options?.theme === 'dark') slot.dataset.ground = 'dark';
  card.append(el('h3', '', c.title), meta, slot);
  grid.append(card);
  try {
    const mount = kit[`mount${c.chart}`];
    if (mount) handles.push(mount(slot, c.data, c.options));
    else slot.innerHTML = kit[`render${c.chart}`](c.data, c.options);
  } catch (error) {
    console.error(`gallery case ${c.id}: ${error.message}`);
    slot.textContent = `Error: ${error.message}`;
  }
}
await document.fonts.ready;
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
document.body.dataset.ready = '1';
