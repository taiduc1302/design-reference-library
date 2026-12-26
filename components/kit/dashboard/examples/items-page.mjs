import { DEMOS } from './demos.mjs';

const q = new URLSearchParams(location.search);
const only = q.get('item');
if (q.get('hostile')) {
  // Typical host-page resets; kit items must render the same under them (scripts/qa_kit_dashboard.py).
  const css = document.createElement('style');
  css.textContent = 'div{padding:3px;line-height:2} span{letter-spacing:1px} p{margin:1em 0;font-size:18px} h3{font-size:24px;font-weight:800;margin:1em 0} article{padding:20px;background:pink} section{text-align:center} button{background:pink;border:2px solid red;padding:6px 10px;font:16px serif} svg{width:100%;height:auto} img{display:block;width:100%;max-width:100%} ul,ol{padding-left:40px;list-style:disc} li{margin:6px 0} nav{padding:20px} table{border:3px double} td,th{padding:10px} *{box-sizing:border-box}';
  document.head.append(css);
}
// ?contrast=aa gives every item the option; ?contrast=page sets the attribute once, on the page, instead.
const extra = q.get('contrast') === 'aa' ? { contrast: 'aa' } : {};
if (q.get('contrast') === 'page') document.documentElement.dataset.kdContrast = 'aa';
const main = document.querySelector('#demos');
window.__handles = {};
for (const demo of DEMOS) {
  if (only && demo.item !== only) continue;
  const section = document.createElement('section');
  section.dataset.item = demo.item;
  const h2 = document.createElement('h2');
  h2.textContent = demo.title;
  const grid = document.createElement('div');
  grid.className = 'demo-grid';
  grid.style.setProperty('--cell', `${demo.cell}px`);
  for (const variant of [...demo.variants, ...(q.get('contrast') ? demo.contrast : [])]) {
    const cell = document.createElement('figure');
    cell.className = 'demo-cell';
    cell.dataset.variant = variant.name;
    const host = document.createElement('div');
    host.className = 'demo-host';
    if (demo.surface) host.dataset.surface = demo.surface;
    const cap = document.createElement('figcaption');
    cap.textContent = variant.name;
    cell.append(host, cap);
    grid.append(cell);
    window.__handles[`${demo.item}/${variant.name}`] = variant.mount(host, extra);
  }
  section.append(h2, grid);
  main.append(section);
}
await document.fonts.ready;
document.body.dataset.ready = '1';
