# Icon kit

82 icons as inline SVG strings, for pages built with this library. No request, no sprite, no icon font.

```js
import { renderIcon, mountIcon, ICON_NAMES } from './index.mjs';

button.innerHTML = `${renderIcon('download', { size: 16 })} Export`;   // decoration: the text names the button
cell.innerHTML = renderIcon('triangle-alert', { size: 16, label: 'Late' }); // stands alone: the label is read
```

| Option | Values | Default |
|---|---|---|
| `size` | pixels from 8 to 256, or 0.5 to 16 `em` or `rem`; `'1em'` follows the text | `24` |
| `label` | text alternative; without it the icon is `aria-hidden` | none |
| `strokeWidth` | 0.5 to 4, in units of the 24-unit drawing | `2` |
| `className` | extra class names | none |

- **`kit-icons.css`** sets an icon on the line of the text beside it. `className: 'ki--spin'` turns `loader-circle` while something loads and stands still under reduced motion.
- **Colour** is `currentColor`: set `color` on the parent. In forced colours the icon follows the system text colour.
- **A label or not.** Give one whenever no text beside the icon says the same. In a button or link that already has a name leave it out, or the name is read twice.
- **Never by icon alone** for a state that matters (late, failed): write the word too, or give the label.
- An option that does not exist (a misspelt `label`) throws a `TypeError`. An unknown name throws a `RangeError` that lists close names. Common older names (`alert-triangle`, `trash-2`, `filter`, `home`) are aliases.
- `iconGroups()` gives the names by group: navigation, action, status, data, object. `examples/gallery.html` shows them all (in a checkout; an export holds a page with one icon).

**Source and licence.** Drawings of [Lucide](https://github.com/lucide-icons/lucide) at commit `d12716834ef2abe45c351e72f023ab69b6738fe2`, unchanged: ISC, and MIT for the ones that come from Feather. Keep [`LICENSE-lucide.txt`](./LICENSE-lucide.txt) with every copy. `index.mjs` is this library's own code. No brand marks are included; a logo needs its owner's permission, not an icon licence. No country flags either: `python scripts/get_flags.py --codes ca,es --out <folder>` in a checkout loads them with their licence.

**Another icon.** Add its name in `scripts/build_kit_icons.py`, download the files at the pinned commit, run the script, then `node --test components/tests/kit-icons.test.mjs`: the test rebuilds every source file from the stored drawing and compares its git id.
