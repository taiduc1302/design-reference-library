import { renderSite } from '../../components/kit/site/index.mjs';
import { mountSchedule } from '../../components/kit/schedule/index.mjs';
import { mountMap } from '../../components/kit/map/index.mjs';
import { mountDiagram } from '../../components/kit/diagram/index.mjs';

// Everything the page says is in data.json. A section with "place" is an empty box that is filled here.
const data = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
// `node write.mjs` puts the same page into index.html, for readers without script. Drawn here too, a change of data.json shows at once.
const page = document.createRange().createContextualFragment(renderSite(data.site)).firstChild; const old = document.querySelector('.ku'); if (!old?.isEqualNode(page)) { old?.remove(); document.body.prepend(page); }
document.title = data.site.title ?? data.site.name; document.documentElement.lang = data.site.lang ?? 'en';
const { theme } = data.site;
mountSchedule(document.querySelector('#plan'), data.schedule, { theme });
mountMap(document.querySelector('#where'), data.map, { height: 380, theme });
mountDiagram(document.querySelector('#decision'), data.diagram, { theme });
document.getElementById(location.hash.slice(1))?.scrollIntoView(); // an address with #place: the browser looked for it before the page was drawn
document.documentElement.dataset.ready = '1';
