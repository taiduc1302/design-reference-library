import { renderSite } from '../../components/kit/site/index.mjs';
import { mountForm } from '../../components/kit/forms/index.mjs';

const data = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
// `node write.mjs` puts the same page into index.html, for readers without script. Drawn here too, a change of data.json shows at once.
const page = document.createRange().createContextualFragment(renderSite(data.site)).firstChild; const old = document.querySelector('.ku'); if (!old?.isEqualNode(page)) { old?.remove(); document.body.prepend(page); }
document.title = data.site.title ?? data.site.name; document.documentElement.lang = data.site.lang ?? 'en';
mountForm(document.querySelector('#form'), data.form, {
  headingLevel: 3, theme: data.site.theme,
  // Nothing is sent yet. Put your own address here, and run checkForm() again where the answers arrive.
  async onSubmit(values) { console.info('Would be sent:', values); return { message: 'This is an example: nothing was sent.' }; },
});
document.getElementById(location.hash.slice(1))?.scrollIntoView(); // an address with #place: the browser looked for it before the page was drawn
document.documentElement.dataset.ready = '1';
