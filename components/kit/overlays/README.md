# Overlay kit

The parts of a page that open, close and take the keyboard: tooltip, menu, dialog, tabs, toast, command menu. Built on the browser's own `<dialog>`, popover and top layer, so nothing is clipped by a parent and no z-index is needed. No library.

Link `kit-overlays.css`. `examples/overlays.html` shows all of them together (in a checkout).

| Part | Call | Use it for | Not for |
|---|---|---|---|
| Tooltip | `attachTooltip(trigger, { text, side?, names? })` | a hint for a control; `names: true` names a button that holds only an icon | text the reader needs: touch has no tooltip |
| Menu | `attachMenu(button, { items, onSelect })` | actions behind a button | choosing one value: use a native `<select>` |
| Dialog | `openDialog({ title, text?, content?, actions?, kind? })` | a question that must be answered, a short form | news: use a toast or text in the page |
| Tabs | `renderTabs(input)`, `mountTabs(target, input, { onChange?, manual? })` | views of one thing, one at a time | steps in an order; content to compare |
| Toast | `createToaster(options).show({ text, kind?, action? })` | the result of something the reader just did | what must be answered or stays true |
| Command menu | `openCommandMenu({ items, onSelect })`, `bindHotkey('k', open)` | many actions or pages, by typing | the only way to an action |

```js
import { attachMenu, openDialog, createToaster } from './index.mjs';

const toaster = createToaster();
attachMenu(button, {
  items: [{ id: 'csv', label: 'CSV table', icon: 'table' }, '-', { id: 'delete', label: 'Delete', danger: true }],
  onSelect: async (id) => {
    if (id !== 'delete') return;
    const { action } = await openDialog({ kind: 'danger', title: 'Delete the plan?', text: 'This cannot be undone.', actions: [{ id: 'keep', label: 'Keep it' }, { id: 'delete', label: 'Delete', kind: 'danger' }] }).result;
    if (action === 'delete') toaster.show({ text: 'Plan deleted', action: { label: 'Undo', onPress: restore } });
  },
});
```

## What each one does

- **Placement.** `placeNear(anchor, size, view, options)` is plain arithmetic and exported: the wanted side, else the opposite, else the roomier one with its height limited; along the anchor the box is shifted into the window.
- **Tooltip.** Waits 400 ms on hover, shows at once on keyboard focus, stays while the pointer is on it or the keyboard focus on its control, Escape hides it.
- **Menu.** Arrow keys go round, Home, End, letters jump, Escape gives the focus back, Tab moves on. Items: `icon` (a name of the icon kit), `hint`, `disabled`, `danger`, `checked`.
- **Dialog.** `result` is a promise of `{ action, data }`: the id of the pressed action, or `null` when dismissed, and the form fields by name. Enter in a field presses the primary action, never a dangerous one. `content` holds fields without a `<form>` (the dialog is one; a `<form>` is refused, except one that sends itself and says so with `data-sends="self"`, as `mountForm` of the form kit does: its fields are then not in `data`), and a `<button>` in it without a type is made a plain one. The primary action asks for `required` fields first; so does a dangerous one in a dialog without a primary action. With `kind: 'danger'` it is an alert, starts on the safe action, and a press beside it does nothing.
- **Tabs.** Arrows select; with `manual: true` they only move and Enter selects (for panels that load slowly).
- **Toast.** Leaves after 5 seconds or longer for a long text. Its clock stands still under the pointer, with the focus on it and while the browser tab is hidden. A message with an action, a warning or an error stays until it is closed: `limit` (3) pushes out only those that leave by themselves. Two at the same moment are said one after the other. Make one toaster per page.
- **Command menu.** Every typed word must match; the start of a label counts most, `keywords` least; accents and upper case do not matter. `searchCommands(items, query)` is exported. `bindHotkey` follows the letter; on a layout without Latin letters, the place of the key.

Words are options (`closeLabel`, `label`, `placeholder`, `emptyText`, `countText`): set them for another language. `theme` is `'light'`, `'dark'` or `'auto'`; a menu and a tooltip take it from the nearest `data-theme`.

## Limits

- Texts are escaped. `html` of a tab and `content` of a dialog are yours: never put raw user input there.
- While a dialog is open, a toast behind it can be seen and heard but not pressed.
- Needs the Popover API and `:modal` (Chrome and Edge 114, Safari 17, Firefox 125).
- No submenus, no nested menus, no right-to-left placement of `start` and `end`.

**Source and status.** Original code; behaviour follows the W3C ARIA Authoring Practices. Icons: [Lucide](../icons/README.md). Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library), not with a screen reader.
