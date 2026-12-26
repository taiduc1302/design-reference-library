import { renderDocument } from '../../components/kit/print/index.mjs';

const report = await (await fetch(new URL('./data.json', import.meta.url))).json();
const main = document.body.appendChild(document.createElement('main')); main.innerHTML = renderDocument(report); document.title = report.title;
document.documentElement.dataset.ready = '1';
