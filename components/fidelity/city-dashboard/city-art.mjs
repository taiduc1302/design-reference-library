// Original placeholder artwork for the City dashboard (this repository's own work, same licence as the repo).
// It stands in for upstream media whose rights are not stated and must not be copied:
//  - the raster navigation background embedded in src/StaticResources/RegisteredResources/Page_*.svg
//    (pattern0: navy field with two teal waves and particles) — redrawn as vector waves, same composition;
//  - the Power BI World Championship 2026 logo (pattern1, an event mark) — replaced by a neutral emblem;
//  - the field-parameter photographs on the metric tiles (author CDN, licence not stated) — vector scenes.
// Callers may pass their own licensed images instead (see `tileImages` in city-dashboard.mjs).

/** Sidebar backdrop, drawn into the author's 281 × 720 band at the author's 0.77 opacity over black. */
export const SIDEBAR_ART = `<g class='cty-art-sidebar'>
<defs>
<linearGradient id='cty-sb-field' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#00183E'/><stop offset='1' stop-color='#002146'/></linearGradient>
<linearGradient id='cty-sb-w1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#002249'/><stop offset='1' stop-color='#002A55'/></linearGradient>
<linearGradient id='cty-sb-w2' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#003A60'/><stop offset='0.55' stop-color='#004668'/><stop offset='1' stop-color='#00557A'/></linearGradient>
<linearGradient id='cty-sb-w3' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#00324F'/><stop offset='1' stop-color='#003B5C'/></linearGradient>
</defs>
<rect width='281' height='720' fill='url(#cty-sb-field)'/>
<path d='M0 352C38 336 92 322 138 330C190 340 222 378 252 396C266 404 276 404 281 402V720H0Z' fill='url(#cty-sb-w1)'/>
<path d='M0 352C38 336 92 322 138 330C190 340 222 378 252 396C266 404 276 404 281 402' fill='none' stroke='#0B6F8C' stroke-opacity='.75' stroke-width='1.1'/>
<path d='M0 452C26 432 58 424 92 430C140 440 168 488 196 532C222 572 250 590 281 594V720H0Z' fill='url(#cty-sb-w2)'/>
<path d='M0 452C26 432 58 424 92 430C140 440 168 488 196 532C222 572 250 590 281 594' fill='none' stroke='#1592B0' stroke-opacity='.8' stroke-width='1.2'/>
<path d='M120 720C150 660 210 640 281 642V720Z' fill='url(#cty-sb-w3)' opacity='.55'/>
<g fill='#27A5C4' fill-opacity='.7'>
<circle cx='14' cy='331' r='.9'/><circle cx='31' cy='318' r='.7'/><circle cx='47' cy='326' r='1'/><circle cx='62' cy='312' r='.6'/><circle cx='79' cy='318' r='.9'/><circle cx='96' cy='305' r='.7'/><circle cx='108' cy='316' r='1.1'/><circle cx='121' cy='301' r='.6'/><circle cx='137' cy='311' r='.9'/><circle cx='151' cy='297' r='.7'/><circle cx='163' cy='318' r='1'/><circle cx='176' cy='306' r='.6'/><circle cx='188' cy='326' r='.9'/><circle cx='199' cy='339' r='1.1'/><circle cx='211' cy='331' r='.7'/><circle cx='219' cy='350' r='1'/><circle cx='230' cy='343' r='.6'/><circle cx='238' cy='362' r='1.1'/><circle cx='249' cy='357' r='.8'/><circle cx='257' cy='371' r='1.2'/><circle cx='265' cy='366' r='.7'/><circle cx='272' cy='380' r='1'/><circle cx='278' cy='374' r='.8'/><circle cx='243' cy='381' r='.7'/><circle cx='262' cy='388' r='.9'/><circle cx='227' cy='368' r='.8'/><circle cx='205' cy='355' r='.6'/><circle cx='184' cy='344' r='.7'/><circle cx='22' cy='344' r='.6'/><circle cx='70' cy='334' r='.6'/>
</g>
</g>`;

/** Neutral emblem in the author's logo box (41, 37, 115 × 71). */
export const EMBLEM = emblemSvg({ lines: ['CITY', 'SUSTAIN-', 'ABILITY'], monogram: 'CS' });

/** The emblem with any wording: up to three short lines and a monogram. Strings must already be escaped.
 *  Exported for components/kit/dashboard (additive). */
export function emblemSvg({ lines = [], monogram = '' } = {}) {
  return `<g class='cty-emblem' transform='translate(41 37)' aria-hidden='true'>
<path d='M6 66V30h8v36M18 66V14h10v52M32 66V38h8v28' fill='none' stroke='#2BB8E0' stroke-width='3' stroke-linejoin='round'/>
<path d='M2 67h44' stroke='white' stroke-width='3' stroke-linecap='round'/>
${lines.map((line, i) => `<text x='52' y='${16 + 10 * i}' fill='white' font-family='Segoe UI, system-ui, sans-serif' font-size='8.5' font-weight='700' letter-spacing='.2'>${line}</text>\n`).join('')}<text x='51' y='64' fill='white' font-family='Segoe UI, system-ui, sans-serif' font-size='27' font-weight='800'>${monogram}</text>
</g>`;
}

const scene = (key, sky, body) => `<svg viewBox='0 0 160 130' preserveAspectRatio='xMidYMid slice' aria-hidden='true'><defs><linearGradient id='cty-tile-sky-${key}' x1='0' y1='0' x2='0' y2='1'>${sky}</linearGradient></defs><rect width='160' height='130' fill='url(#cty-tile-sky-${key})'/>${body}</svg>`;

/** Metric tile scenes, keyed by Parameter Order (0 Livability … 4 Emissions). */
export const TILE_ART = {
  0: scene(0, "<stop offset='0' stop-color='#0D2238'/><stop offset='.6' stop-color='#173E5E'/><stop offset='1' stop-color='#0F2E49'/>",
    "<path d='M0 112V96h8V84h6v-9h7v21h6V70h9v26h5V88h8v-24h4v-8h4v8h4v40h6V80h8v16h5V66h10v30h6V84h8v12h5V76h7v20h7V90h6v22Z' fill='#06111E'/>" +
    "<g fill='#F6B26B' fill-opacity='.85'><rect x='31' y='76' width='2' height='2'/><rect x='31' y='84' width='2' height='2'/><rect x='51' y='70' width='2' height='2'/><rect x='55' y='80' width='2' height='2'/><rect x='97' y='72' width='2' height='2'/><rect x='101' y='84' width='2' height='2'/><rect x='127' y='82' width='2' height='2'/></g>" +
    "<g fill='#4FC3F7' fill-opacity='.8'><rect x='75' y='86' width='2' height='2'/><rect x='115' y='88' width='2' height='2'/><rect x='14' y='90' width='2' height='2'/></g>" +
    "<rect y='112' width='160' height='18' fill='#0A1C2E'/><path d='M0 116h160' stroke='#2E6F9E' stroke-opacity='.5'/>"),
  1: scene(1, "<stop offset='0' stop-color='#5D6E86'/><stop offset='.55' stop-color='#9A8E9A'/><stop offset='1' stop-color='#3F4B5C'/>",
    "<path d='M0 100l30-6 40 8 50-10 40 6v32H0Z' fill='#4A5566'/><path d='M60 96l22-18 22 18v20H60Z' fill='#E9E2DA' fill-opacity='.85'/><path d='M56 98l26-22 26 22' fill='none' stroke='#3B4250' stroke-width='3'/>" +
    "<rect x='70' y='100' width='7' height='7' fill='#FFC97A'/><rect x='88' y='100' width='7' height='7' fill='#FFC97A'/><path d='M0 116h160v14H0Z' fill='#36404E'/>"),
  2: scene(2, "<stop offset='0' stop-color='#6D8296'/><stop offset='.6' stop-color='#8FA3B3'/><stop offset='1' stop-color='#4E6070'/>",
    "<path d='M0 104h160v26H0Z' fill='#3E4C59'/><rect x='34' y='76' width='92' height='30' rx='5' fill='#2B3946'/><g fill='#D9F0FF' fill-opacity='.85'><rect x='40' y='81' width='12' height='10' rx='1'/><rect x='56' y='81' width='12' height='10' rx='1'/><rect x='72' y='81' width='12' height='10' rx='1'/><rect x='88' y='81' width='12' height='10' rx='1'/><rect x='104' y='81' width='16' height='10' rx='1'/></g>" +
    "<circle cx='52' cy='107' r='5' fill='#141B22'/><circle cx='108' cy='107' r='5' fill='#141B22'/><path d='M0 112h160' stroke='#C8D6E0' stroke-opacity='.4'/>"),
  3: scene(3, "<stop offset='0' stop-color='#5E7F7A'/><stop offset='.6' stop-color='#86A39A'/><stop offset='1' stop-color='#41594F'/>",
    "<path d='M0 108c30-10 60-12 80-6s50 4 80-4v32H0Z' fill='#2F4A3B'/><g fill='#24402F'><circle cx='40' cy='86' r='14'/><circle cx='60' cy='80' r='18'/><circle cx='112' cy='84' r='15'/><circle cx='130' cy='90' r='11'/></g><g stroke='#1B2B21' stroke-width='3'><path d='M60 96v14M40 98v10M112 98v12'/></g>"),
  4: scene(4, "<stop offset='0' stop-color='#6B7C8C'/><stop offset='.6' stop-color='#8796A3'/><stop offset='1' stop-color='#56636F'/>",
    "<path d='M58 30c-10-8-2-18 10-16 8-10 24-6 24 4 12 0 14 12 4 16-6 6-22 6-30 2-6 2-10-2-8-6Z' fill='#C9D2DA' fill-opacity='.75'/><path d='M84 46c-8-6 0-14 10-12 6-8 20-4 18 4 10 2 8 12-2 12-6 4-18 4-26-4Z' fill='#D8E0E6' fill-opacity='.6'/>" +
    "<g fill='#2F3A44'><rect x='62' y='44' width='8' height='66'/><rect x='88' y='58' width='8' height='52'/><rect x='48' y='96' width='70' height='16'/></g><path d='M0 110h160v20H0Z' fill='#47535E'/>"),
};
