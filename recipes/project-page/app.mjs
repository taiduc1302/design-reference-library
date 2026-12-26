import { renderSite } from '../../components/kit/site/index.mjs';
import { mountSchedule } from '../../components/kit/schedule/index.mjs';
import { mountMap } from '../../components/kit/map/index.mjs';
import { mountDiagram } from '../../components/kit/diagram/index.mjs';

// Everything the page says is in data.json. A section with "place" is an empty box that is filled here.
const data = await (await fetch(new URL('./data.json', import.meta.url))).json();
document.body.insertAdjacentHTML('afterbegin', renderSite(data.site)); document.title = data.site.title;
mountSchedule(document.querySelector('#plan'), data.schedule);
mountMap(document.querySelector('#where'), data.map, { height: 380 });
mountDiagram(document.querySelector('#decision'), data.diagram);
document.documentElement.dataset.ready = '1';
