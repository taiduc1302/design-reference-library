import { mountDeck } from '../../components/kit/deck/index.mjs';

const deck = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
const main = document.body.appendChild(document.createElement('main')); document.title = deck.title;
mountDeck(main, deck, { keys: 'page', address: true });
document.documentElement.dataset.ready = '1';
