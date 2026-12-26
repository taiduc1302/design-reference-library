/**
 * Overlay kit: the parts that open, close and take the keyboard. Tooltip, menu, dialog, tabs, toast and command menu.
 * Built on the browser's own <dialog>, popover and top layer; behaviour follows the ARIA Authoring Practices. Original code.
 */
export { OverlayError, placeNear } from './core.mjs';
export { attachTooltip } from './tooltip.mjs';
export { attachMenu } from './menu.mjs';
export { openDialog } from './dialog.mjs';
export { renderTabs, mountTabs, EXAMPLE_TABS } from './tabs.mjs';
export { createToaster } from './toast.mjs';
export { openCommandMenu, searchCommands, bindHotkey } from './command.mjs';
