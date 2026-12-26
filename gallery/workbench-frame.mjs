/** The preview of the workbench: draws one library item in a page of its own, so that its styles meet no others. The page around it
 *  names an item of the index, a function that the index lists and the data; nothing that arrives here is run as code. */
import { filesOf } from './workbench-model.mjs';

const id = new URLSearchParams(location.search).get('id'); const host = document.querySelector('#host'); const root = document.documentElement;
const tell = (message) => parent.postMessage({ from: 'workbench-frame', id, ...message }, location.origin);
const height = () => Math.ceil(Math.max(document.body.scrollHeight, host.getBoundingClientRect().bottom + 16)); let handle = null;

try {
  const index = await (await fetch('../catalog/library-index.json')).json(); const item = index.items.find((i) => i.id === id); if (!item?.primary) throw new Error('This item has nothing to draw.');
  const files = filesOf(item);
  await Promise.all(files.css.map((f) => new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `../${f}`; l.onload = l.onerror = ok; document.head.append(l); })));
  const mod = await import(`../${files.entry}`); const size = item.reference_size; const kind = item.primary.host; document.body.dataset.host = kind; document.title = `${item.title}, preview`;
  // The box each kind of item expects around it, the same as on the example pages of the export.
  if (kind === 'box' && size) host.style.cssText = `width:${size.width}px;max-width:100%;height:${size.height}px;overflow:hidden`;
  else if (kind === 'aspect' && size) host.style.cssText = `width:min(100%,${size.width}px);aspect-ratio:${size.width}/${size.height}`;
  else if (kind === 'width' && size) host.style.cssText = `width:min(100%,${size.width}px)`;
  else if (kind === 'inline') host.style.cssText = 'display:inline-block;vertical-align:middle';
  addEventListener('message', async (event) => {
    if (event.source !== parent || event.origin !== location.origin || event.data?.to !== 'workbench-frame') return;
    const { turn, render, mount, before = [], input, options } = event.data;
    try {
      if (!item.exports.render.includes(render) || (mount && !item.exports.mount.includes(mount))) throw new Error('This function is not in the catalogue.');
      const rest = options === undefined ? [input] : [input, options];
      // Drawn as text first: what the component refuses is refused here, and the last good picture stays.
      const html = mod[render](...rest); handle?.destroy?.(); handle = null; host.replaceChildren();
      if (mount) handle = mod[mount](host, ...before, ...rest); else host.innerHTML = html;
      await document.fonts.ready; await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      root.dataset.turn = turn; tell({ turn, ok: true, height: height(), html });
    } catch (error) { root.dataset.turn = turn; tell({ turn, ok: false, error: String(error?.message ?? error) }); }
  });
  new ResizeObserver(() => tell({ height: height() })).observe(host);
  tell({ ready: true });
} catch (error) { tell({ ready: false, error: String(error?.message ?? error) }); }
