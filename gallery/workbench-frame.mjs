/** The preview of the workbench: draws one library item in a page of its own, so that its styles meet no others. The page around it
 *  names an item of the index, a function that the index lists and the data. Some kits take fields of trusted markup (html); the policy in
 *  workbench-frame.html keeps scripts and event handlers inside them from running, in this preview only. */
import { boxOf, filesOf, sentenceOf } from './workbench-model.mjs';

const id = new URLSearchParams(location.search).get('id'); const host = document.querySelector('#host'); const root = document.documentElement;
const tell = (message) => parent.postMessage({ from: 'workbench-frame', id, ...message }, location.origin);
const height = () => Math.ceil(Math.max(document.body.scrollHeight, host.getBoundingClientRect().bottom + 16)); let handle = null; const { matchMedia } = window;

try {
  const index = await (await fetch('../catalog/library-index.json')).json(); const item = index.items.find((i) => i.id === id); if (!item?.primary) throw new Error('This item has nothing to draw.');
  const files = filesOf(item);
  await Promise.all(files.css.map((f) => new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `../${f}`; l.onload = ok; l.onerror = () => no(new Error(f)); document.head.append(l); })));
  const mod = await import(`../${files.entry}`); document.body.dataset.host = item.primary.host; document.title = `${item.title}, preview`;
  host.style.cssText = boxOf(item);
  addEventListener('message', async (event) => {
    if (event.source !== parent || event.origin !== location.origin || event.data?.to !== 'workbench-frame') return;
    const { turn, render, mount, before = [], input, options, still } = event.data;
    try {
      if (!item.exports.render.includes(render) || (mount && !item.exports.mount.includes(mount))) throw new Error('This function is not in the catalogue.');
      // Notes which options are asked for: a misspelt one never is, and most items do not refuse it.
      const asked = new Set(); const rest = options === undefined ? [input] : [input, new Proxy(options, { get: (o, k) => { asked.add(k); return Reflect.get(o, k); }, has: (o, k) => { asked.add(k); return k in o; } })];
      if (still) window.matchMedia = (q) => (/prefers-reduced-motion: *reduce/.test(q) ? Object.assign(new EventTarget(), { matches: true, media: q }) : matchMedia.call(window, q));
      // Drawn as text first: what the component refuses is refused here, and the last good picture stays.
      const html = mod[render](...rest); handle?.destroy?.(); handle = null; host.replaceChildren();
      if (mount) handle = mod[mount](host, ...before, ...rest); else host.innerHTML = html;
      // A drawing with theme "dark" or "auto" paints no ground of its own: it stands on that of the page.
      const night = asked.has('theme') && (options.theme === 'dark' || (options.theme === 'auto' && matchMedia.call(window, '(prefers-color-scheme: dark)').matches)); document.body.style.cssText = night ? 'background:#1A2029;color:#E8ECF2' : '';
      await document.fonts.ready; await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      root.removeAttribute('data-used'); root.dataset.turn = turn; tell({ turn, ok: true, height: height(), unread: Object.keys(options ?? {}).filter((k) => !asked.has(k)) });
    } catch (error) { root.dataset.turn = turn; tell({ turn, ok: false, error: sentenceOf(error) }); } finally { window.matchMedia = matchMedia; }
  });
  // A link inside a drawing opens beside the workbench: here it would take the preview away.
  addEventListener('click', (event) => { const a = event.target.closest?.('a[href]'); if (!a || event.defaultPrevented) return; const to = new URL(a.getAttribute('href'), location.href); if (to.href.split('#')[0] === location.href.split('#')[0]) return; event.preventDefault(); window.open(to, '_blank', 'noopener'); });
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { root.dataset.used = ''; }, true);
  new ResizeObserver(() => tell({ height: height() })).observe(host);
  tell({ ready: true });
} catch (error) { tell({ ready: false, error: String(error?.message ?? error) }); }
