import { mountForm } from '../../components/kit/forms/index.mjs';

const { form, start, prices } = JSON.parse(await (await fetch(new URL('./data.json', import.meta.url))).text());
const main = document.body.appendChild(document.createElement('main')); document.title = form.title;
const money = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 });

mountForm(main, form, {
  headingLevel: 1, values: start,
  // The rule of the price. `values` holds checked answers: numbers are numbers, a wrong or missing one is not there.
  result({ boat, hours, guests, food }) {
    if (boat === undefined || hours === undefined || guests === undefined) return 'Choose a boat and write the hours and the guests.';
    const { hour, seats } = prices.boats[boat];
    if (guests > seats) return `This boat has ${seats} seats. Take the larger one, or two trips.`;
    const rows = [[`Boat, ${hours} h at ${money.format(hour)}`, money.format(hours * hour)], ['Crew and fuel', money.format(prices.start)], ...(food ? [[`Food, ${guests} at ${prices.food}`, money.format(guests * prices.food)]] : [])];
    return { label: 'The trip costs', value: money.format(hours * hour + prices.start + (food ? guests * prices.food : 0)), rows, text: 'Canadian dollars, taxes included. Valid for the season of 2027.' };
  },
});
document.documentElement.dataset.ready = '1';
