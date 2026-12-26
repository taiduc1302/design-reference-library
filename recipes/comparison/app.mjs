import { renderSite } from '../../components/kit/site/index.mjs';

const site = await (await fetch(new URL('./data.json', import.meta.url))).json();
document.body.insertAdjacentHTML('afterbegin', renderSite(site)); document.title = site.title;
document.documentElement.dataset.ready = '1';
