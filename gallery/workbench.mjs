import { WIDTHS, commandOf, editable, examplesOf, filesOf, findItems, readJson, snippetOf } from './workbench-model.mjs';

const $ = (id) => document.getElementById(id); const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text ?? '' });
const ui = Object.fromEntries(['find', 'kind', 'count', 'list', 'main', 'title', 'use', 'not', 'status', 'links', 'example', 'widths', 'stage', 'preview', 'error', 'input', 'options', 'note', 'copied', 'code', 'reset'].map((k) => [k, $(k)]));
const state = { items: [], item: null, examples: [], example: null, width: 'full', html: '', turn: 0, ready: false, height: 400, now: null };
const KINDS = { kit: 'Kits', component: 'Components', page: 'Pages' };

const problem = (text) => { ui.error.hidden = !text; ui.error.textContent = text ?? ''; };
const url = (more) => { const p = new URLSearchParams(location.search); for (const [k, v] of Object.entries(more)) if (v) p.set(k, v); else p.delete(k); return `?${p}`; };

function fit() {
  const room = ui.stage.clientWidth; const wide = state.width === 'full' ? room : Number(state.width); const scale = Math.min(1, room / wide); const page = state.item?.primary?.host === 'page'; const high = page ? 900 : Math.min(4000, Math.max(120, state.height));
  ui.preview.style.cssText = `width:${wide}px;height:${high}px;transform:scale(${scale})`; ui.stage.style.height = `${Math.ceil(high * scale) + 2}px`;
}

/** Reads the editors, sends the data to the preview and renews the code. */
function draw() {
  const e = state.example; if (!e || !state.ready) return;
  try {
    const input = ui.input.readOnly ? e.input : readJson(ui.input.value, 'Data'); const options = ui.options.readOnly ? e.options : readJson(ui.options.value, 'Options'); if (input === undefined) throw new Error('Data is empty');
    state.now = { input, options }; state.turn += 1; ui.main.setAttribute('aria-busy', 'true');
    ui.preview.contentWindow.postMessage({ to: 'workbench-frame', turn: state.turn, render: e.render, mount: e.mount, before: e.before, input: JSON.parse(JSON.stringify(input)), options }, location.origin);
  } catch (error) { problem(error.message); }
}
let wait = 0; const later = () => { clearTimeout(wait); wait = setTimeout(draw, 250); };

function choose(id, write = true) {
  const e = state.examples.find((x) => x.id === id) ?? state.examples[0]; state.example = e; ui.example.value = e.id; const [a, b] = [editable(e.input), editable(e.options)];
  ui.input.value = a ?? '(This data is too long to edit here. "Copy page code" holds all of it.)'; ui.input.readOnly = a === null; ui.options.value = b ?? ''; ui.options.readOnly = b === null;
  ui.note.textContent = `Drawn by ${e.mount ?? e.render}. Changes are drawn at once and stay in this window.`; if (write) history.replaceState(null, '', url({ example: e.id === 'default' ? '' : e.id })); draw();
}

async function open(id) {
  const item = state.items.find((i) => i.id === id) ?? state.items[0]; if (state.item === item) return; state.item = item; state.ready = false; state.example = null; state.examples = []; ui.main.setAttribute('aria-busy', 'true'); problem();
  for (const a of ui.list.querySelectorAll('a')) if (a.dataset.id === item.id) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current');
  ui.title.textContent = item.title; ui.use.textContent = item.use_for; ui.not.textContent = `Not for: ${item.not_for}`; document.title = `${item.title} | Workbench`;
  const sources = item.upstreams ?? (item.upstream ? [item.upstream] : []);
  ui.status.textContent = sources.length ? `${item.kind === 'kit' ? 'Looks' : 'Adapted'} from ${sources.map((s) => s.repository).join(', ')}. ${item.status.approved ? 'Approved.' : 'The owner has not approved the likeness yet.'}` : 'Original to this library. Not reviewed by the owner yet.';
  const folder = item.entrypoint.slice(0, item.entrypoint.lastIndexOf('/')); ui.links.replaceChildren(...[[item.usage_doc, 'How to use it'], [item.kind === 'kit' && `${folder}/README.md`, 'Read me'], [item.demo, 'Its own page'], [item.source_doc, 'Source and differences']].filter(([f]) => f).map(([f, name]) => Object.assign(el('a', name), { href: `../${f}` })));
  ui.preview.title = `Preview of ${item.title}`; // replace, not src: a new address of a frame would be a step of its own for the Back button.
  ui.preview.contentWindow.location.replace(new URL(`workbench-frame.html?id=${encodeURIComponent(item.id)}`, location.href)); state.height = 400; fit();
  try {
    const files = filesOf(item); const [mod, fixtures] = await Promise.all([import(`../${files.entry}`), import(`../${files.fixtures}`)]); if (state.item !== item) return;
    state.examples = examplesOf(item, fixtures, mod); ui.example.replaceChildren(...state.examples.map((e) => Object.assign(el('option', e.label), { value: e.id }))); choose(new URLSearchParams(location.search).get('example'), false);
  } catch (error) { problem(`The item could not be loaded: ${error.message}`); ui.main.setAttribute('aria-busy', 'false'); }
}

function list() {
  const found = findItems(state.items, ui.find.value, ui.kind.value); ui.count.textContent = `${found.length} of ${state.items.length} items`;
  ui.list.replaceChildren(...found.map((i) => { const li = el('li'); const a = Object.assign(el('a', i.title), { href: `?id=${i.id}` }); a.dataset.id = i.id; if (i === state.item) a.setAttribute('aria-current', 'page'); li.append(a); return li; }));
}

addEventListener('message', (event) => {
  const m = event.data; if (event.source !== ui.preview.contentWindow || event.origin !== location.origin || m?.from !== 'workbench-frame' || m.id !== state.item?.id) return;
  if (m.ready === true) { state.ready = true; draw(); return; } if (m.ready === false) { problem(m.error); return; }
  if (m.height && m.height !== state.height) { state.height = m.height; fit(); }
  if (m.turn !== state.turn) return; ui.main.setAttribute('aria-busy', 'false');
  if (m.ok) { problem(); state.html = m.html; ui.code.textContent = snippetOf(state.item, state.example, state.now); ui.main.dataset.drawn = `${state.item.id}/${state.example.id}/${m.turn}`; } else problem(m.error);
});

ui.list.addEventListener('click', (event) => { const a = event.target.closest('a'); if (!a || event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); history.pushState(null, '', url({ id: a.dataset.id, example: '' })); open(a.dataset.id); });
addEventListener('popstate', () => { const p = new URLSearchParams(location.search); const id = p.get('id') ?? state.items[0].id; if (id === state.item?.id) choose(p.get('example'), false); else open(id); });
ui.find.addEventListener('input', list); ui.kind.addEventListener('change', list); ui.example.addEventListener('change', () => choose(ui.example.value)); ui.input.addEventListener('input', later); ui.options.addEventListener('input', later); ui.reset.addEventListener('click', () => choose(state.example.id));
ui.widths.append(...WIDTHS.map(([value, name]) => { const label = el('label', name); const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'width', value, checked: value === (new URLSearchParams(location.search).get('width') ?? 'full') }); label.append(radio); return label; }));
ui.widths.addEventListener('change', (event) => { state.width = event.target.value; history.replaceState(null, '', url({ width: state.width === 'full' ? '' : state.width })); fit(); });
new ResizeObserver(fit).observe(ui.stage);
document.querySelector('.actions').addEventListener('click', async (event) => {
  const what = event.target.closest('[data-copy]')?.dataset.copy; if (!what || !state.now) return; const texts = { code: () => snippetOf(state.item, state.example, state.now), html: () => state.html, command: () => commandOf(state.item) };
  try { await navigator.clipboard.writeText(texts[what]()); ui.copied.textContent = 'Copied'; } catch { ui.copied.textContent = 'The browser refused the clipboard. The code is below.'; document.querySelector('details').open = true; } setTimeout(() => { ui.copied.textContent = ''; }, 4000);
});

try {
  const index = await (await fetch('../catalog/library-index.json')).json(); const order = Object.keys(KINDS); state.items = index.items.filter((i) => i.primary?.render && i.primary.fixture).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  ui.kind.append(...order.map((k) => Object.assign(el('option', KINDS[k]), { value: k }))); const p = new URLSearchParams(location.search); if (WIDTHS.some(([v]) => v === p.get('width'))) state.width = p.get('width');
  open(p.get('id')); list();
} catch (error) { ui.title.textContent = 'The catalogue could not be loaded'; problem(`${error.message}. Open this page through a local web server.`); ui.main.setAttribute('aria-busy', 'false'); }
