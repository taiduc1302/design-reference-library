/**
 * Icon kit: a small named set of Lucide icons as inline SVG strings, for the pages built with this library.
 * No request, no sprite file, no icon font. The drawings are Lucide's (lucide.mjs, LICENSE-lucide.txt); this module
 * is the library's own code.
 *
 *   renderIcon('ship')                                decoration beside a text: hidden from screen readers
 *   renderIcon('triangle-alert', { label: 'Late' })   an icon that stands alone: the label is its text alternative
 */
import { ICONS, ALIASES, LUCIDE_COMMIT } from './lucide.mjs';

export const SOURCE = { repository: 'https://github.com/lucide-icons/lucide', commit: LUCIDE_COMMIT, licence: 'ISC AND MIT', notice: 'LICENSE-lucide.txt' };

/** Every icon name, in the order of the groups. */
export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

const own = (object, key) => (typeof key === 'string' && Object.hasOwn(object, key) ? object[key] : undefined);
const escapeAttr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The name an icon is stored under: `alert-triangle` gives `triangle-exclamation-point`; null for an unknown name. */
export function resolveIconName(name) {
  if (own(ICONS, name)) return name;
  return own(ALIASES, name) ?? null;
}

/** Names of one group ("navigation", "action", "status", "data", "object"), or a Map of all groups. */
export function iconGroups() {
  const groups = new Map();
  for (const name of ICON_NAMES) groups.set(ICONS[name][0], [...(groups.get(ICONS[name][0]) ?? []), name]);
  return groups;
}

function closest(name) {
  const words = String(name).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  return [...ICON_NAMES, ...Object.keys(ALIASES)].filter((n) => words.some((w) => n.split('-').includes(w))).slice(0, 5);
}

/**
 * One icon as an SVG string. It takes the text colour (`currentColor`).
 * @param {string} name a name of ICON_NAMES or an alias
 * @param {{ size?: number|string, label?: string, strokeWidth?: number, className?: string }} [options]
 *   size: pixels from 8 to 256, or a CSS length from 0.5 to 16 em or rem ("1em" follows the text); default 24.
 *   label: text alternative. Without it the icon is hidden from assistive technology, so give one whenever no text
 *   beside the icon says the same. In a button or link that already has a name leave it out.
 */
export function renderIcon(name, options) {
  if (options !== null && options !== undefined && (typeof options !== 'object' || Array.isArray(options))) throw new TypeError('options must be an object');
  // A misspelt label would leave the icon without a name, so a name that is not an option is refused.
  const { size = 24, label = null, strokeWidth = 2, className = '', ...other } = options ?? {};
  for (const k of Object.keys(other)) throw new TypeError(`${k} is not an option; use size, label, strokeWidth, className`);
  const key = resolveIconName(name);
  if (!key) {
    const near = closest(name);
    throw new RangeError(`unknown icon ${JSON.stringify(name) ?? String(name)}${near.length ? `; close names: ${near.join(', ')}` : '; see ICON_NAMES'}`);
  }
  const length = typeof size === 'number' ? (size >= 8 && size <= 256 ? String(size) : null) : /^(\d*\.)?\d+r?em$/.test(size) && parseFloat(size) >= 0.5 && parseFloat(size) <= 16 ? size : null;
  if (length === null) throw new RangeError('size must be a number from 8 to 256 or a length from 0.5 to 16 em or rem, such as "1em"');
  if (typeof strokeWidth !== 'number' || !(strokeWidth >= 0.5 && strokeWidth <= 4)) throw new RangeError('strokeWidth must be a number from 0.5 to 4');
  if (label !== null && (typeof label !== 'string' || !label.trim())) throw new TypeError('label must be a text; leave it out for a decorative icon');
  if (typeof className !== 'string' || !/^[\w -]*$/.test(className)) throw new TypeError('className must be class names separated by spaces');
  const access = label === null ? ' aria-hidden="true"' : ` role="img" aria-label="${escapeAttr(label)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="ki${className ? ` ${className.trim()}` : ''}" width="${length}" height="${length}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" focusable="false"${access}>${ICONS[key][2]}</svg>`;
}

/** Puts one icon into `target` (replacing its children); returns { update(name, options), destroy() }. */
export function mountIcon(target, name, options) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const draw = (n, o) => { target.innerHTML = renderIcon(n, o); };
  draw(name, options);
  return { update: draw, destroy: () => target.replaceChildren() };
}

export const EXAMPLE_ICON = 'ship';
