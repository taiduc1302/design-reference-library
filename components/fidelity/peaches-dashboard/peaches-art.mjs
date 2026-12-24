// Original artwork for the Peaches dashboard port (this repository's own, MIT). It replaces media that is not
// vendored: the Power BI World Championship emblem in the page backgrounds, the author's CDN photographs and video
// loops (Trade Insight, Volume Efficiency, Welcome cover) and the world-countries TopoJSON of the shape maps.
// See SOURCE.md D1, D2, D5.

// Single quotes are escaped too, so the URL is safe inside single-quoted attributes of the measures' markup.
const svgUrl = (m) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(m).replaceAll("'", '%27');

/** Emblem drawn in the place of the event logo (x 31-165, y 28-95 of the page background): peach mark + caps. */
export const EMBLEM = `<g aria-hidden='true'>
<g transform='translate(31 30)'>
<path d='M15 13c-7.5 0-13 6.2-13 14.6C2 38.4 8.6 47 15.6 47c2.2 0 3.6-.8 4.4-.8s2.2.8 4.4.8C31.4 47 38 38.4 38 27.6 38 19.2 32.5 13 25 13c-2.6 0-4 1-5 1s-2.4-1-5-1z' fill='#C96A3A'/>
<path d='M20 14c-1.5 6-1.5 20 0 32' stroke='#8A4425' stroke-width='1.4' fill='none' stroke-linecap='round'/>
<path d='M20.5 13.5C21 7 25 2.5 31 2c-.4 6.2-4.6 10.6-10.5 11.5z' fill='#FAF6F0'/>
<path d='M8 52h24l-2.5 9h-19z' fill='#FAF6F0'/>
</g>
<text x='76' y='36.6' font-family='Jost, system-ui, sans-serif' font-size='9.6' font-weight='400' letter-spacing='2.4' fill='#D5CEC7'>PEACH ATLAS</text>
<text x='76' y='49.6' font-family='Jost, system-ui, sans-serif' font-size='9.6' font-weight='600' letter-spacing='1.6' fill='#FAF6F0'>WORLD</text>
<text x='76' y='62.6' font-family='Jost, system-ui, sans-serif' font-size='9.6' font-weight='600' letter-spacing='1.6' fill='#FAF6F0'>EDITION</text>
<text x='75' y='94.5' font-family='Jost, system-ui, sans-serif' font-size='37' font-weight='300' fill='#C96A3A'>26</text>
</g>`;

const icon = (d, extra = '') => `<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'${extra}>${d}</svg>`;
/** Navigation icons (own drawings in a 24-unit grid, 1.5 stroke - the weight of the background's icons). */
export const NAV_ICONS = {
  Welcome: icon("<rect x='3' y='3' width='7' height='9' rx='1.5'/><rect x='14' y='3' width='7' height='5' rx='1.5'/><rect x='14' y='12' width='7' height='9' rx='1.5'/><rect x='3' y='16' width='7' height='5' rx='1.5'/>"),
  Overview: icon("<circle cx='12' cy='12' r='9.5'/><path d='M2.5 12h19'/><path d='M12 2.5c2.6 2.7 3.9 5.9 3.9 9.5s-1.3 6.8-3.9 9.5c-2.6-2.7-3.9-5.9-3.9-9.5s1.3-6.8 3.9-9.5z'/>"),
  Production: icon("<path d='M3 21 13.5 10.5'/><path d='M9.2 14.8 6.9 12.5a3 3 0 0 1 0-4.2l.5-.5 2.3 2.3a3 3 0 0 1 0 4.2z'/><path d='M9.2 14.8l2.3 2.3a3 3 0 0 0 4.2 0l.5-.5-2.3-2.3a3 3 0 0 0-4.2 0z'/><path d='M12.6 11.4 10.3 9.1a3 3 0 0 1 0-4.2l.5-.5 2.3 2.3a3 3 0 0 1 0 4.2z'/><path d='M12.6 11.4l2.3 2.3a3 3 0 0 0 4.2 0l.5-.5-2.3-2.3a3 3 0 0 0-4.2 0z'/><path d='M15.4 8.6c-.2-2.3.9-4.3 2.9-5.1.6 2.2-.4 4.3-2.4 5.4z'/><path d='M15.4 8.6c2.3.2 4.3-.9 5.1-2.9-2.2-.6-4.3.4-5.4 2.4z'/>"),
  Trade: icon("<path d='M20 8H4'/><path d='m8 4-4 4 4 4'/><path d='M4 16h16'/><path d='m16 12 4 4-4 4'/>"),
  'Tabular View': icon("<rect x='3' y='3' width='18' height='18' rx='2'/><path d='M3 9h18'/><path d='M3 15h18'/><path d='M12 3v18'/>"),
};
export const CALENDAR_ICON = "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'><rect x='3.5' y='5' width='17' height='15.5' rx='2'/><path d='M3.5 10h17'/><path d='M8 3v4'/><path d='M16 3v4'/></svg>";
export const PIN_ICON = "<svg viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'><path d='M12 21.5s-7-6.2-7-11.8a7 7 0 0 1 14 0c0 5.6-7 11.8-7 11.8z'/><circle cx='12' cy='9.7' r='2.4'/></svg>";

/** Sidebar backdrop: one linear gradient fitted to colours sampled from the page backgrounds (mean error 4/255). */
export const SIDEBAR_GRADIENT = Object.freeze({
  x1: 239, y1: 1, x2: -249.4, y2: 441.3,
  stops: [[0, '#3D2F28'], [0.091, '#3D2F28'], [0.137, '#3E2F28'], [0.183, '#413128'], [0.228, '#433229'], [0.274, '#463329'], [0.319, '#483429'],
    [0.365, '#483429'], [0.411, '#453127'], [0.456, '#412E26'], [0.502, '#3E2B24'], [0.548, '#3A2922'], [0.593, '#372621'], [0.639, '#33231E'],
    [0.684, '#2F201C'], [0.73, '#2B1E19'], [0.776, '#271B16'], [0.821, '#241814'], [0.867, '#201511'], [0.913, '#1E1410'], [1, '#1E1410']],
});

/** Trade Insight backdrop (replaces the two video loops): warm sea, hull silhouettes, haze. Tinted by the measure's overlays. */
export const INSIGHT_ART = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 283 550' preserveAspectRatio='xMidYMid slice'>
<defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#d9a27a'/><stop offset='.42' stop-color='#a8643e'/><stop offset='1' stop-color='#3b1d10'/></linearGradient>
<filter id='b'><feGaussianBlur stdDeviation='6'/></filter></defs>
<rect width='283' height='550' fill='url(#s)'/>
<g filter='url(#b)' opacity='.55'><circle cx='60' cy='90' r='70' fill='#f3c9a0'/><circle cx='230' cy='470' r='90' fill='#2a140a'/><circle cx='70' cy='480' r='60' fill='#e3a57a'/></g>
<path d='M-10 232h303v6H-10z' fill='#f1c7a2' opacity='.35'/>
<path d='M28 225 52 150h160l26 75z' fill='#3a1f12' opacity='.8'/>
<g fill='#5a3220' opacity='.85'><rect x='62' y='118' width='26' height='34'/><rect x='92' y='102' width='26' height='50'/><rect x='122' y='112' width='26' height='40'/><rect x='152' y='96' width='26' height='56'/><rect x='182' y='122' width='22' height='30'/></g>
<g stroke='#f3c9a0' stroke-width='1' opacity='.25'><path d='M0 300c40-6 80 6 120 0s80-6 163 0'/><path d='M0 340c40-6 80 6 120 0s80-6 163 0'/><path d='M0 385c40-6 80 6 120 0s80-6 163 0'/></g>
</svg>`);

/** Volume Efficiency backdrop (replaces the orchard photographs): leaves, fruit and a crate in green shade. */
export const ORCHARD_ART = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 381 337' preserveAspectRatio='xMidYMid slice'>
<defs><radialGradient id='p' cx='.38' cy='.35' r='.7'><stop offset='0' stop-color='#ffd2a8'/><stop offset='.5' stop-color='#e48a58'/><stop offset='1' stop-color='#9c4a2a'/></radialGradient>
<linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#3d5a2a'/><stop offset='1' stop-color='#14200f'/></linearGradient><filter id='b'><feGaussianBlur stdDeviation='5'/></filter></defs>
<rect width='381' height='337' fill='url(#g)'/>
<g filter='url(#b)' opacity='.7' fill='#5f7d3a'><ellipse cx='90' cy='60' rx='70' ry='22' transform='rotate(-20 90 60)'/><ellipse cx='300' cy='40' rx='80' ry='24' transform='rotate(15 300 40)'/><ellipse cx='330' cy='190' rx='60' ry='18' transform='rotate(-35 330 190)'/></g>
<circle cx='300' cy='150' r='34' fill='url(#p)'/><circle cx='340' cy='105' r='26' fill='url(#p)'/><circle cx='255' cy='95' r='22' fill='url(#p)' opacity='.85'/>
<path d='M235 250h160v95H235z' fill='#6e4a2c'/><path d='M235 262h160M235 290h160M235 318h160' stroke='#4b301b' stroke-width='3'/>
<circle cx='270' cy='240' r='24' fill='url(#p)'/><circle cx='318' cy='236' r='26' fill='url(#p)'/><circle cx='364' cy='244' r='22' fill='url(#p)'/>
</svg>`);

/** Welcome cover backdrop (replaces the cover photograph and video). */
export const COVER_ART = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1280 628' preserveAspectRatio='xMidYMid slice'>
<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='.6'><stop offset='0' stop-color='#2c1f17'/><stop offset='.55' stop-color='#6b3a22'/><stop offset='1' stop-color='#c47a45'/></linearGradient>
<radialGradient id='p' cx='.38' cy='.35' r='.7'><stop offset='0' stop-color='#ffd9b0'/><stop offset='.45' stop-color='#ec8f5c'/><stop offset='1' stop-color='#a4442b'/></radialGradient><filter id='b'><feGaussianBlur stdDeviation='18'/></filter></defs>
<rect width='1280' height='628' fill='url(#g)'/>
<g filter='url(#b)' opacity='.6'><circle cx='980' cy='120' r='150' fill='#f6c48e'/><circle cx='1180' cy='520' r='170' fill='#4c5a2c'/><circle cx='760' cy='560' r='120' fill='#3a2418'/></g>
<path d='M700 300C820 250 960 280 1100 230S1260 180 1300 160' stroke='#3b2516' stroke-width='14' fill='none' stroke-linecap='round'/>
<circle cx='930' cy='360' r='88' fill='url(#p)'/><circle cx='1060' cy='310' r='76' fill='url(#p)'/><circle cx='1170' cy='380' r='80' fill='url(#p)'/>
</svg>`);
