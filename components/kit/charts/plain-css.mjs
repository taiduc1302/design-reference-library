/**
 * The look of style "plain". It travels with the chart: a chart rendered as a string holds these rules in its SVG, a mounted one puts them
 * into the page once. So a plain chart needs no stylesheet, in a page, a slide or a printed document.
 *
 * Colours and typeface come from the page's --look-… properties where it sets them (--look-dark-… for theme "dark"), else from the values
 * below. The six series colours were checked as a set with a palette validator, light on #FFFFFF and dark on #1A2029: lightness, chroma,
 * 3:1 against the ground, and neighbours apart for common colour blindness.
 */
export const PLAIN_FAMILY = "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** role: [name of the page's property, light, dark]. The order of the series roles is the order of the slots in marks.mjs. */
export const PLAIN_ROLES = Object.freeze({
  ink: ['text', '#1F2733', '#E8ECF2'], label: ['muted', '#566070', '#A8B2C0'], grid: ['line', '#DEE2E8', '#323B48'], reference: ['text', '#1F2733', '#E8ECF2'], benchmark: ['edge', '#7D8898', '#7C8899'], quiet: ['quiet', '#B3BDCA', '#566273'],
  plate: ['surface', '#FFFFFF', '#1A2029'], focus: ['accent', '#1D4ED8', '#9DBDF7'],
  'series-1': ['accent', '#1D4ED8', '#5B8DEF'], 'series-2': ['series-2', '#BD5209', '#D9772F'], 'series-3': ['series-3', '#0B7A5D', '#2FA083'], 'series-5': ['series-4', '#8A5CD0', '#9B7BE0'], 'series-4': ['series-5', '#B8860B', '#BD8F22'], 'series-6': ['series-6', '#B83280', '#D45F9A'],
  'on-series-1': ['on-accent', '#FFFFFF', '#10192B'], 'on-series-2': ['on-series-2', '#FFFFFF', '#10192B'], 'on-series-3': ['on-series-3', '#FFFFFF', '#10192B'], 'on-series-5': ['on-series-4', '#FFFFFF', '#10192B'], 'on-series-4': ['on-series-5', '#10192B', '#10192B'], 'on-series-6': ['on-series-6', '#FFFFFF', '#10192B'],
  positive: ['good', '#0B7A5D', '#4FBF9C'], negative: ['bad', '#B42318', '#F08A80'], total: ['muted', '#566070', '#A8B2C0'], 'on-positive': ['on-good', '#FFFFFF', '#10192B'], 'on-negative': ['on-bad', '#FFFFFF', '#10192B'], 'on-total': ['on-muted', '#FFFFFF', '#10192B'],
  'level-1': ['level-1', '#C9D8FB', '#22375F'], 'level-2': ['level-2', '#97B4F6', '#2F5296'], 'level-3': ['level-3', '#6189EC', '#4675CE'], 'level-4': ['level-4', '#2E5FDB', '#7BA3F4'], 'level-5': ['level-5', '#173C9E', '#BCD1FB'],
  'band-1': ['band-1', '#C8D0DB', '#4A5667'], 'band-2': ['band-2', '#DBE0E8', '#3B4554'], 'band-3': ['band-3', '#E9ECF1', '#2E3744'], 'band-4': ['band-4', '#F4F6F8', '#252C37'],
});
const roles = (dark) => Object.entries(PLAIN_ROLES).map(([role, [name, light, night]]) => `--kc-${role}:var(--look-${dark ? 'dark-' : ''}${name}, ${dark ? night : light})`).join(';');
const P = '.kc--plain';

const SLIDE = `${P}:is(.kk .kp-figure>*):not([data-kc='sparkline'],[data-kc='delta-pill'])`; // the figure of a slide of the deck kit: the chart grows with the slide
export const PLAIN_CSS = [
  `${P}{${roles(false)};position:relative;display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;margin:0;padding:0;border:0;float:none;background:var(--kc-surface, transparent);color:var(--kc-ink);text-align:left;letter-spacing:normal;text-transform:none}`,
  `${P}[data-theme='dark']{${roles(true)}}`,
  `@media (prefers-color-scheme:dark){${P}[data-theme='auto']{${roles(true)}}}`,
  `${P} :is(.kc__plot,.kc__canvas){display:block;box-sizing:border-box;max-width:100%;margin:0;padding:0;border:0;background:none}${P} .kc__plot{position:relative}${P} .kc__plot:focus{outline:none}${P} .kc__plot:focus-visible{outline:2px solid var(--kc-focus);outline-offset:2px}`,
  `${P} .kc__canvas>svg{display:block;max-width:100%;height:auto;overflow:visible}`,
  `${P} :is(.kc__canvas>*,.kc-tip){direction:ltr}`, // text-anchor follows the direction: on a page read from the right the texts would stand on the bars
  `${P} .kc-sr{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}`,
  `${P} .kcx,${P} .kcx text{font:400 12px/1.2 var(--look-font, ${PLAIN_FAMILY});font-variant-numeric:tabular-nums;letter-spacing:normal;word-spacing:normal}`,
  `${P} .kcx text{fill:var(--kc-label);stroke:none;dominant-baseline:central}${P} .kcx tspan{dominant-baseline:inherit}`, // WebKit does not hand it down to a tspan; Firefox moves words that stand bare behind one, so number and name both have theirs
  `${P} .kcx :is(.kcx__cat,.kcx__val,.kcx__strong,.kcx__big){fill:var(--kc-ink)}${P} .kcx .kcx__strong{font-weight:600}${P} .kcx .kcx__big{font-size:19.5px;font-weight:600}${P} .kcx .kcx__axis{fill:var(--kc-label);font-style:normal}${P} .kcx .kcx__on{fill:var(--kc-on,#FFFFFF)}`,
  `${P} .kcx :is(.kcx__grid,.kcx__zero,.kcx__link,.kcx__target,.kcx__none,.kcx__track,.kcp-ref){fill:none;stroke:var(--kc-grid);stroke-width:1}`,
  `${P} .kcx .kcx__grid{stroke-dasharray:none;opacity:1}${P} .kcx .kcx__zero{stroke:var(--kc-benchmark)}${P} .kcx .kcx__link{stroke:var(--kc-label);stroke-dasharray:2 2}${P} .kcx .kcx__target{stroke:var(--kc-reference);stroke-width:2.5}${P} .kcx .kcx__track{stroke:var(--kc-band-3);stroke-width:inherit}${P} .kcx .kcp-ref{stroke:var(--kc-label);stroke-dasharray:4 3}`,
  `${P} .kcx .kcm{fill:var(--kc-mark);stroke:none}${P} .kcx .kcm-dot{stroke:var(--kc-plate);stroke-width:1.5}${P} .kcx-scatter .kcx__cat,${P} .kcx .kcp-over{paint-order:stroke;stroke:var(--kc-plate);stroke-width:3px;stroke-linejoin:round}`,
  `${P} .kcx .kcp-line{fill:none;stroke:var(--kc-mark);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}${P} .kcx .kcp-lead{fill:none;stroke:var(--kc-mark);stroke-width:1.25;stroke-linecap:round}${P} .kcx .kcp-line[data-dash]{stroke-width:1.75;stroke-dasharray:5 4}${P} .kcx .kcp-line[data-dash='dots']{stroke-width:2.25;stroke-dasharray:0.1 4.5}${P} .kcx .kcp-area{fill:var(--kc-mark);opacity:0.12}`,
  `${P} .kcx :is(.kcm-t,.kcm-size){display:none}${P} .kcx .kcx__tex{fill:none;stroke:rgb(255 255 255 / 0.75);stroke-width:2}${P} .kcx .kcx__dot{fill:rgb(255 255 255 / 0.75)}${P} .kcx .kcm-size{fill:var(--kc-mark)}${P} .kcx .kcx__hatch{fill:none;stroke:var(--kc-label);stroke-width:1;opacity:0.45}${P} .kcx .kcx__speck{fill:var(--kc-label);opacity:0.55}`,
  `${P}[data-kc-patterns] .kcx :is(.kcm-t,.kcm-size){display:inline}${P}[data-kc-patterns] .kcx .kcx__on{paint-order:stroke;stroke:var(--kc-mark);stroke-width:4px;stroke-linejoin:round}${P}[data-kc-patterns] .kcx .kcm-cell{fill:var(--kc-band-3)}`,
  `${P} .kc-cursor{position:absolute;z-index:2;box-sizing:border-box;margin:0;padding:0;pointer-events:none;border:2px solid var(--kc-focus);background:none}${P} .kc-cursor[hidden]{display:none}`,
  `${P} .kc-tip{position:absolute;left:0;top:0;z-index:3;box-sizing:border-box;max-width:100%;margin:0;padding:8px 10px;pointer-events:none;opacity:0;visibility:hidden;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border:1px solid var(--kc-grid);border-radius:8px;background:var(--kc-plate);color:var(--kc-ink);box-shadow:0 4px 16px rgb(15 23 42 / 0.14);font:400 13px/1.45 var(--look-font, ${PLAIN_FAMILY});font-variant-numeric:tabular-nums}`,
  `${P} .kc-tip[data-on='true']{opacity:1;visibility:visible}${P} .kc-tip :is(.kc-tip__head,.kc-tip__row,.kc-tip__dot,.kc-tip__name,.kc-tip__value){margin:0;padding:0;border:0;background:none;font:inherit;color:inherit;float:none;box-sizing:border-box}${P} .kc-tip .kc-tip__head{display:block;margin-bottom:2px;font-weight:600;overflow:hidden;text-overflow:ellipsis}${P} .kc-tip .kc-tip__row{display:flex;align-items:center;gap:6px}${P} .kc-tip .kc-tip__dot{flex:none;width:10px;height:3px;border-radius:2px;background:var(--kc-dot,currentColor)}${P} .kc-tip .kc-tip__dot[data-dashed='true']{background:repeating-linear-gradient(90deg,var(--kc-dot,currentColor) 0 3px,transparent 3px 5px)}${P} .kc-tip .kc-tip__name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--kc-label)}${P} .kc-tip .kc-tip__value{flex:none;margin-left:10px;font-weight:600}`,
  `${P}:is([data-kc='sparkline'],[data-kc='delta-pill']){display:inline-block;width:auto;vertical-align:middle}${P}[data-kc='delta-pill'],${P}[data-kc='delta-pill'] :is(.kc__plot,.kc__canvas){margin:0;padding:0;font:600 13px/1.5 var(--look-font, ${PLAIN_FAMILY})}${P} .kcp-pill{margin:0;padding:0;background:none;letter-spacing:normal;word-spacing:normal;text-transform:none;font:600 13px/1.5 var(--look-font, ${PLAIN_FAMILY});font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--kc-label)}${P} .kcp-pill[data-tone='good']{color:var(--kc-positive)}${P} .kcp-pill[data-tone='bad']{color:var(--kc-negative)}`,
  `${SLIDE}{flex:1;min-height:0;display:flex}${SLIDE} :is(.kc__plot,.kc__canvas){flex:1;min-width:0;min-height:0;display:flex}${SLIDE} .kc__canvas>svg{flex:1;width:100%;height:100%;min-height:0}`,
  `@media (forced-colors:active){${P} .kcx{forced-color-adjust:none}${P} .kcx :is(text,tspan){fill:CanvasText!important}${P} .kcx-scatter .kcx__cat,${P} .kcx .kcp-over{stroke:Canvas!important}${P} .kcx .kcm{fill:Canvas!important;stroke:CanvasText!important;stroke-width:1}${P} .kcx [data-kc-t='0']>.kcm{fill:CanvasText!important}${P} .kcx [data-kc-t='0']>.kcx__on{fill:Canvas!important;stroke:none!important}${P} .kcx [data-kc-t]:not([data-kc-t='0'])>.kcx__on{paint-order:stroke;stroke:Canvas!important;stroke-width:4px}${P} .kcx :is(.kcm-t,.kcm-size){display:inline}${P} .kcx :is(.kcm-size,.kcx__dot){fill:CanvasText!important}${P} .kcx .kcx__tex{stroke:CanvasText!important}${P} .kcx :is(.kcp-line,.kcp-lead){stroke:CanvasText!important}${P} .kcx [data-kc-t='0']>.kcp-line{stroke:Highlight!important}${P} .kcx [data-kc-t='1']>.kcp-line{stroke-dasharray:8 3}${P} .kcx [data-kc-t='2']>.kcp-line{stroke-dasharray:2 3}${P} .kcx [data-kc-t='3']>.kcp-line{stroke-dasharray:8 3 2 3}${P} .kcx .kcp-area{display:none}${P} .kcx .kcm-dot{fill:CanvasText!important;stroke:Canvas!important}${P} .kcx :is(.kcx__grid,.kcx__none,.kcm-cell){stroke:GrayText!important}${P} .kcx :is(.kcx__zero,.kcx__link,.kcp-ref){stroke:CanvasText!important}${P} .kcx .kcx__target{stroke:Highlight!important;stroke-width:4}${P} .kcx .kcx__band{fill:Canvas!important;stroke:GrayText}${P} .kcx .kcx__hatch{stroke:GrayText!important;opacity:1}${P} .kcx .kcx__speck{fill:GrayText!important;opacity:1}${P} .kc-cursor{border-color:Highlight}${P} .kc-tip{border-color:CanvasText;box-shadow:none}${P} .kc-tip .kc-tip__dot{background:CanvasText!important}}`,
].join('\n');

/** Puts the rules into the page (or the shadow tree) of a mounted chart, once. */
export function plainSheet(target) {
  const root = target.getRootNode?.(); const home = root?.host ? root : target.ownerDocument.head;
  if (!home || home.querySelector('style[data-kc-plain]')) return;
  const style = target.ownerDocument.createElement('style'); style.setAttribute('data-kc-plain', ''); style.textContent = PLAIN_CSS; home.append(style);
}
