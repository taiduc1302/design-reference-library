import { renderSite } from '../../components/kit/site/index.mjs';

const site = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
// `node write.mjs` puts the same page into index.html, for readers without script. Drawn here too, a change of data.json shows at once.
const page = document.createRange().createContextualFragment(renderSite(site)).firstChild; const old = document.querySelector('.ku'); if (!old?.isEqualNode(page)) { old?.remove(); document.body.prepend(page); }
document.title = site.title ?? site.name; document.documentElement.lang = site.lang ?? 'en';
document.getElementById(location.hash.slice(1))?.scrollIntoView(); // an address with #place: the browser looked for it before the page was drawn
document.documentElement.dataset.ready = '1';
