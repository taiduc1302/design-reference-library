import { renderSite } from '../../components/kit/site/index.mjs';
import { mountForm } from '../../components/kit/forms/index.mjs';

const data = await (await fetch(new URL('./data.json', import.meta.url))).json();
document.body.insertAdjacentHTML('afterbegin', renderSite(data.site)); document.title = data.site.title;
mountForm(document.querySelector('#form'), data.form, {
  headingLevel: 3,
  // Nothing is sent yet. Put your own address here, and run checkForm() again where the answers arrive.
  async onSubmit(values) { console.info('Would be sent:', values); return { message: 'This is an example: nothing was sent.' }; },
});
document.documentElement.dataset.ready = '1';
