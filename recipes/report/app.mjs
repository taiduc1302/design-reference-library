import { renderDocument } from '../../components/kit/print/index.mjs';

const report = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
const main = document.body.appendChild(document.createElement('main')); main.innerHTML = renderDocument(report); document.title = report.title;
document.getElementById(location.hash.slice(1))?.scrollIntoView(); // an address with #place: the browser looked for it before the page was drawn
document.documentElement.dataset.ready = '1';
