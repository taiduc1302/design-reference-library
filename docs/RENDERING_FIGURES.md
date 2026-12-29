# Rendering a figure from data

`scripts/render_component.py` turns a catalogue id and JSON data into a file: PNG, one self-contained HTML page or SVG. It is meant for reports, articles, slides and static sites that have no JavaScript front end.

It needs Python 3.9+ with the `playwright` package and its Chromium, the same as the browser checks of this repository. It starts no server and makes no network request.

## First figure

```bash
python scripts/render_component.py --list                                    # ids, sizes, formats, example states
python scripts/render_component.py --id city-radar --out radar.png           # the built-in example
python scripts/render_component.py --id city-radar --dump-input radar.json   # write its input, then edit it
python scripts/render_component.py --id city-radar --input radar.json --out radar.svg
```

The input contract is in the item's `USAGE.md` and `input.schema.json`; `--list` shows which items have them. Wrong input ends with exit code 1 or 2 and a message that names the problem.

## Choosing the data

| Option | Effect |
|---|---|
| `--state NAME` | a built-in example instead of your data; `NAME[2]` picks one item of a set |
| `--input FILE` | your JSON; `-` reads standard input |
| `--input FILE --merge` | your JSON laid over the example: objects merge, lists and single values replace |
| `--variant NAME` | for ids with several forms: `city-notifications-panel` (`insights`, `complete`, `page2`) and `city-ranking-cells` (`gap`, `yoy`, `sparkline`) |

## Choosing the output

| Option | Effect |
|---|---|
| `--out x.png` | screenshot; `--scale 2` by default, or `--pixel-width 1200` for an exact width |
| `--out x.html` | static page with fonts and the CSS rules in use; `--interactive` embeds the modules too; `--fluid` follows the window width |
| `--out x.svg` | only where the item is one SVG, or for an inner SVG named with `--selector` |
| `--width`, `--height` | CSS px; one side keeps the proportion; `--height auto` takes the content height |
| `--background`, `--transparent`, `--padding` | what is behind and around the figure |
| `--theme-css FILE` | your stylesheet after the component's own |
| `--split`, `--columns`, `--gap` | sets of several inputs |

A set is a JSON list. Several figures in one browser session:

```json
{ "defaults": { "scale": 2 },
  "figures": [
    { "id": "peaches-kpi-row", "input": "kpi.json", "merge": true, "out": "kpi.png" },
    { "id": "city-ranking-cells", "variant": "yoy", "out": "yoy.svg" } ] }
```

```bash
python scripts/render_component.py --batch figures.json
```

Paths in the file are relative to it. One failed figure does not stop the others; the exit code is then 1.

## From Python

```python
import sys; sys.path.insert(0, r'<library checkout>/scripts')
from render_component import render, RenderSession

render('city-radar', 'radar.png', input={...})
with RenderSession() as session:                 # one browser for many figures
    render('peaches-kpi-row', 'kpi.png', session=session)
```

## Rights and limits

- HTML and SVG files carry the source, the commit and the licence text as comments; PNG files carry the source as a text field. When you publish a figure, keep the MIT notice of the source report with your project. See [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).
- The example data is fictional. Do not publish it as real figures.
- Kits work by the same command: `--id kit-schedule --out plan.png`. Their examples are the states (`--state sequence`); with your own `--input` name the example whose function should draw it by `--variant` (`--id kit-charts --variant bar --input loans.json`). Your data get your options only, by `--options look.json`: give a chart its `title` there. With `--merge` the options of the example stay. A kit is as high as its content unless you give `--height`.
- `kit-motion` and `city-metric-image` draw nothing and have no command-line form.
- The three design systems and the pattern pages are demo pages: PNG only, without your data.
