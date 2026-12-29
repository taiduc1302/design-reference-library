import { WIDTHS, baseOf, commandOf, drawable, editable, examplesOf, filesOf, findItems, linksOf, notDrawn, readJson, readOptions, snippetOf, stillOf } from './workbench-model.mjs';

const $ = (id) => document.getElementById(id); const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text ?? '' });
const ui = Object.fromEntries(['find', 'kind', 'count', 'list', 'main', 'title', 'use', 'not', 'status', 'links', 'more', 'example', 'widths', 'stage', 'preview', 'error', 'hint', 'input', 'options', 'note', 'command', 'copied', 'base', 'codename', 'code', 'reset'].map((k) => [k, $(k)]));
const state = { items: [], item: null, examples: [], example: null, width: 'full', turn: 0, ready: false, height: 400, now: null, drawn: false };
const KINDS = { kit: 'Kits', component: 'Components', page: 'Pages', 'design-system': 'Design systems', 'token-data': 'Tokens as data', tool: 'Commands' };

const problem = (text) => { ui.error.hidden = !text; ui.error.textContent = text ?? ''; if (text) { ui.hint.textContent = ''; code(''); } };
const url = (more) => { const p = new URLSearchParams(location.search); for (const [k, v] of Object.entries(more)) if (v) p.set(k, v); else p.delete(k); return `?${p}`; };
let slow = 0; const busy = (on) => { clearTimeout(slow); ui.main.setAttribute('aria-busy', String(on)); if (on) slow = setTimeout(() => { problem('The preview does not answer. Reload the page.'); busy(false); }, 15000); };
const code = (text, name = 'Page code') => { ui.codename.textContent = name; ui.code.textContent = text; };

// What the reader typed, per example, for as long as this tab is open: over another example, another item, the way back and a reload.
const drafts = new Map(); const shelf = new Map(); let kept = true; const key = () => `${state.item.id}/${state.example.id}`;
try { for (const [k, v] of JSON.parse(sessionStorage.getItem('workbench') ?? '[]')) drafts.set(k, v); } catch { /* a browser that keeps nothing */ }
function store() { try { sessionStorage.setItem('workbench', JSON.stringify([...drafts])); kept = true; } catch { kept = false; } }

function fit() {
  const room = ui.stage.clientWidth; const wide = state.width === 'full' ? room : Number(state.width); const scale = Math.min(1, room / wide); const page = state.item?.primary?.host === 'page'; const high = page ? 900 : Math.min(4000, Math.max(120, state.height));
  ui.preview.style.cssText = `width:${wide}px;height:${high}px;transform:scale(${scale})`; ui.stage.style.height = `${Math.ceil(high * scale) + 2}px`;
}

const read = (field, way) => { try { return way(field.value); } catch (error) { field.setAttribute('aria-invalid', 'true'); throw error; } };

/** Reads the editors and sends the data to the preview. Each call is a turn of its own: an answer to an earlier one no longer counts. */
let wait = 0;
function draw(still = false) {
  clearTimeout(wait); wait = 0; const e = state.example; if (!e || !state.ready) return; state.turn += 1; state.drawn = false; for (const f of [ui.input, ui.options]) f.removeAttribute('aria-invalid');
  try {
    const input = ui.input.readOnly ? e.input : read(ui.input, (s) => { const v = readJson(s, 'Data'); if (v === undefined) throw new Error('Data is empty'); return v; }); const options = ui.options.readOnly ? e.options : read(ui.options, readOptions);
    state.now = { input, options }; busy(true);
    ui.preview.contentWindow.postMessage({ to: 'workbench-frame', turn: state.turn, render: e.render, mount: e.mount, before: e.before, input: JSON.parse(JSON.stringify(input)), options, still }, location.origin);
  } catch (error) { problem(error.message); busy(false); }
}

function say() {
  const own = drafts.has(key()); const e = state.example; ui.reset.textContent = !own && shelf.has(key()) ? 'Back to my data' : 'Back to the example';
  ui.note.textContent = `Drawn by ${e.mount ?? e.render}. ${own ? 'This is your own data. It stays' : 'Changes are drawn at once and stay'} in this tab${kept ? ' until you close it' : ' until you reload it: the browser has no room to keep more'}.${/"(html|overlay)"\s*:/.test(ui.input.value) ? ' Fields named html or overlay go into the page as markup: use only text from people you trust there.' : ''}`;
}

function edited() {
  if (!state.example) return; drafts.set(key(), { input: ui.input.readOnly ? null : ui.input.value, options: ui.options.readOnly ? null : ui.options.value }); store(); say(); clearTimeout(wait); wait = setTimeout(draw, 250); if (state.ready) busy(true);
}

function choose(id) {
  const e = state.examples.find((x) => x.id === id) ?? state.examples[0]; state.example = e; ui.example.value = e.id; const [a, b] = [editable(e.input), editable(e.options)]; const own = drafts.get(key()); const long = '(This is too long to edit here. "Copy page code" holds all of it.)';
  ui.input.value = own?.input ?? a ?? long; ui.input.readOnly = a === null; ui.options.value = own?.options ?? b ?? long; ui.options.readOnly = b === null;
  history.replaceState(null, '', url({ example: e.id === 'default' ? '' : e.id })); say(); draw();
}

async function open(item, id) {
  clearTimeout(wait); wait = 0; Object.assign(state, { item: item ?? null, ready: false, example: null, examples: [], now: null, drawn: false }); problem(); code(''); ui.hint.textContent = ''; ui.more.textContent = ''; ui.input.value = ''; ui.options.value = ''; ui.example.replaceChildren();
  for (const a of ui.list.querySelectorAll('a')) if (a.dataset.id === item?.id) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current');
  const plain = !item || !drawable(item); ui.main.toggleAttribute('data-plain', plain); ui.command.hidden = !item; busy(!plain); document.title = `${item?.title ?? 'Unknown item'} | Workbench`;
  if (!item) { ui.title.textContent = `There is no item “${id}”`; ui.use.textContent = 'Choose one from the list.'; ui.not.textContent = ''; ui.status.textContent = ''; ui.links.replaceChildren(); return; }
  ui.title.textContent = item.title; ui.use.textContent = item.use_for; ui.not.textContent = `Not for: ${item.not_for}`; ui.command.textContent = item.exportable === false ? 'Copy command' : 'Copy export command';
  const sources = item.upstreams ?? (item.upstream ? [item.upstream] : []);
  ui.status.textContent = sources.length ? `${item.kind === 'kit' ? 'Looks' : 'Adapted'} from ${sources.map((s) => s.repository).join(', ')}. ${item.status.approved ? 'Approved.' : 'The owner has not approved the likeness yet.'}` : 'Original to this library. Not reviewed by the owner yet.';
  ui.links.replaceChildren(...linksOf(item).map(([f, name]) => Object.assign(el('a', name), { href: `../${f}` })));
  if (plain) { ui.more.textContent = item.kind === 'tool' ? 'Nothing to draw: this item is a command.' : 'Nothing to draw here: this item is styles or code without a picture of its own. The pages above show it in use.'; return; }
  ui.preview.title = `Preview of ${item.title}`; // replace, not src: a new address of a frame would be a step of its own for the Back button.
  ui.preview.contentWindow.location.replace(new URL(`workbench-frame.html?id=${encodeURIComponent(item.id)}`, location.href)); state.height = 400; fit();
  try {
    const files = filesOf(item); const [mod, fixtures] = await Promise.all([import(`../${files.entry}`), import(`../${files.fixtures}`)]); if (state.item !== item) return;
    state.examples = examplesOf(item, fixtures, mod); ui.example.replaceChildren(...state.examples.map((e) => Object.assign(el('option', e.label), { value: e.id }))); const left = notDrawn(item, state.examples); if (left.length) ui.more.textContent = `Also in this item, without an example here: ${left.join(', ')}.`;
    choose(new URLSearchParams(location.search).get('example'));
  } catch (error) { if (state.item !== item) return; problem(`The item could not be loaded: ${error.message}`); busy(false); }
}

/** The address says what is open: at the start, after a click and on the way back. */
function show() {
  const p = new URLSearchParams(location.search); const width = p.get('width'); state.width = WIDTHS.some(([v]) => v === width) ? width : 'full'; for (const r of ui.widths.querySelectorAll('input')) r.checked = r.value === state.width; fit();
  const id = p.get('id'); const item = id === null ? state.items[0] : state.items.find((i) => i.id === id.toLowerCase()); history.replaceState(null, '', url({ id: id === null ? '' : item?.id ?? id, width: state.width === 'full' ? '' : state.width }));
  if (!item || item !== state.item) open(item, id); else if (state.example && (p.get('example') ?? 'default') !== state.example.id) choose(p.get('example'));
}

function list() {
  const found = findItems(state.items, ui.find.value, ui.kind.value); ui.count.textContent = `${found.length} of ${state.items.length} items`;
  ui.list.replaceChildren(...found.map((i) => { const li = el('li'); const a = Object.assign(el('a', i.title), { href: `?id=${i.id}` }); a.dataset.id = i.id; if (i === state.item) a.setAttribute('aria-current', 'page'); li.append(a); return li; }));
}

const renew = () => code(snippetOf(state.item, state.example, state.now, baseOf(ui.base.value)));
addEventListener('message', (event) => {
  const m = event.data; if (event.source !== ui.preview.contentWindow || event.origin !== location.origin || m?.from !== 'workbench-frame' || m.id !== state.item?.id) return;
  if (m.ready === true) { state.ready = true; draw(); return; } if (m.ready === false) { problem(`The preview could not be loaded: ${m.error}`); busy(false); return; }
  if (m.height && m.height !== state.height) { state.height = m.height; fit(); }
  if (m.turn !== state.turn || wait) return; busy(false);
  if (m.ok) { problem(); state.drawn = true; state.now.unread = m.unread; renew(); ui.hint.textContent = m.unread.length ? `Not read while drawing: the option ${m.unread.map((k) => `“${k}”`).join(', ')}. Check the name.` : ''; ui.main.dataset.drawn = `${state.item.id}/${state.example.id}/${m.turn}`; } else problem(m.error);
});

// The focus goes to the title, as after opening a page: the title is read out, and the item is the next stop of the Tab key.
ui.list.addEventListener('click', (event) => { const a = event.target.closest('a'); if (!a || event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); const to = url({ id: a.dataset.id, example: '' }); if (to !== location.search) history.pushState(null, '', to); show(); ui.title.focus(); });
addEventListener('popstate', show);
ui.find.addEventListener('input', list); ui.kind.addEventListener('change', list); ui.example.addEventListener('change', () => choose(ui.example.value)); ui.input.addEventListener('input', edited); ui.options.addEventListener('input', edited); ui.base.addEventListener('input', () => { if (state.drawn) renew(); });
ui.reset.addEventListener('click', () => { if (!state.example) return; const [from, to] = drafts.has(key()) ? [drafts, shelf] : [shelf, drafts]; if (from.has(key())) { to.set(key(), from.get(key())); from.delete(key()); store(); } choose(state.example.id); });
ui.widths.append(...WIDTHS.map(([value, name]) => { const label = el('label', name); label.append(Object.assign(document.createElement('input'), { type: 'radio', name: 'width', value })); return label; }));
ui.widths.addEventListener('change', (event) => { state.width = event.target.value; history.replaceState(null, '', url({ width: state.width === 'full' ? '' : state.width })); fit(); });
new ResizeObserver(fit).observe(ui.stage);

/** Waits until the last change is drawn or refused: what is copied is what the page shows. */
async function settled() { if (wait) draw(); for (let i = 0; i < 100 && ui.main.getAttribute('aria-busy') === 'true'; i += 1) await new Promise((ok) => setTimeout(ok, 50)); return state.drawn; }
/** The picture of the preview, drawn without motion first: a number that still counts up would be copied wrong, and a page that shows its parts while it is scrolled would stay hidden.
 *  What the reader has opened inside a drawing (a tab, a filter) is taken as it stands. */
async function still() {
  const anew = state.item.primary.host === 'page' || !ui.preview.contentDocument.documentElement.hasAttribute('data-used'); if (anew) { draw(true); await settled(); }
  const html = stillOf(state.item, ui.preview.contentDocument.querySelector('#host').innerHTML, baseOf(ui.base.value)); if (anew) draw(); return html;
}
let gone = 0; const tell = (text) => { clearTimeout(gone); ui.copied.textContent = text; gone = setTimeout(() => { ui.copied.textContent = ''; }, text === 'Copied' ? 4000 : 12000); };
document.querySelector('.actions').addEventListener('click', async (event) => {
  const what = event.target.closest('[data-copy]')?.dataset.copy; if (!what || !state.item) return; if (what !== 'command' && !await settled()) { tell(`Not copied: ${ui.error.hidden ? 'nothing is drawn yet' : 'see the message under the preview'}.`); return; }
  const [name, text] = what === 'command' ? ['Command', commandOf(state.item)] : what === 'html' ? ['Drawn HTML', await still()] : ['Page code', ui.code.textContent];
  try { await navigator.clipboard.writeText(text); tell('Copied'); } catch {
    await settled(); ui.main.querySelector('details').open = true; code(text, name); getSelection().selectAllChildren(ui.code); tell('The browser refused the clipboard. The text is selected below: copy it with the keyboard.');
  }
});

try {
  const index = await (await fetch('../catalog/library-index.json')).json(); const order = Object.keys(KINDS); state.items = [...index.items].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  ui.kind.append(...order.map((k) => Object.assign(el('option', KINDS[k]), { value: k }))); list(); show();
} catch (error) { ui.title.textContent = 'The catalogue could not be loaded'; problem(`${error.message}. Open this page through a local web server.`); busy(false); }
