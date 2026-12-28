import { renderBarChart, renderLineChart, renderDonutChart } from '../../components/kit/charts/index.mjs';

// One message, several sizes. Everything the pictures say is in data.json; scripts/build_pictures.py saves each [data-picture] as a PNG.
const data = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text()); const DRAW = { bar: renderBarChart, line: renderLineChart, donut: renderDonutChart };
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside.filter(Boolean)); return e; };
// On a phone a picture of 1080 px is about 390 px wide. Text of the chart is 13 px, so the chart is drawn small and shown larger.
const ZOOM = 2.6;

function picture(p) {
  const wide = p.width / p.height > 1.4; const chart = make('div', { className: 'chart' }); const title = make('p', { className: 'title', textContent: data.title });
  const box = make('article', { className: wide ? 'picture wide' : 'picture' }, make('p', { className: 'name', textContent: data.name }), title, data.figure && make('p', { className: 'figure' }, make('strong', { textContent: data.figure.value }), make('span', { textContent: data.figure.label })), data.chart && chart, data.source && make('p', { className: 'source', textContent: data.source }));
  box.dataset.picture = p.file; box.style.width = `${p.width}px`; box.style.height = `${p.height}px`;
  main.append(make('section', {}, make('h2', { textContent: p.file }), make('p', { textContent: `${p.width} × ${p.height}: ${p.for}` }), make('div', { className: 'show' }, box)));
  // The chart takes the place that the words leave; the title grows as far as they allow it.
  const fits = () => box.scrollHeight <= p.height && box.scrollWidth <= p.width && (!data.chart || wide || chart.clientHeight >= 150 * ZOOM);
  let size = wide ? 76 : 96; do { title.style.fontSize = `${size}px`; size -= 2; } while (!fits() && size > 44);
  if (data.chart) { const { type, data: numbers, options } = data.chart; chart.innerHTML = `<div style="zoom:${ZOOM}">${DRAW[type](numbers, { ...options, style: 'plain', theme: 'light', width: Math.floor(chart.clientWidth / ZOOM), height: Math.floor(chart.clientHeight / ZOOM) })}</div>`; }
}

const main = document.body.appendChild(make('main', {}, make('h1', { textContent: 'Pictures' }))); document.title = `Pictures: ${data.title}`; await document.fonts.load('700 40px Inter'); await document.fonts.load('400 40px Inter'); data.pictures.forEach(picture);
document.documentElement.dataset.ready = '1';
