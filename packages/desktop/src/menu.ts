import type {
  Menu,
  MenuItem,
  MenuItemConstructorOptions,
  NavigationHistory,
} from "electron";

import { zoomMenuItem, type ButtonWindow } from "./window-buttons.js";

/** The focused window's history that Back and Forward walk. */
export type MenuHistory = Pick<
  NavigationHistory,
  "canGoBack" | "goBack" | "canGoForward" | "goForward"
>;

export interface MenuDependencies {
  current(): Menu | null;
  item(options: MenuItemConstructorOptions): MenuItem;
  build(items: MenuItem[]): Menu;
  set(menu: Menu): void;
  focusedWindow(): ButtonWindow | null;
  focusedHistory(): MenuHistory | null;
}

const isHelp = (item: MenuItem) =>
  item.role?.toLowerCase() === "help" || /help/i.test(item.label ?? "");

const isView = (item: MenuItem) => item.role?.toLowerCase() === "viewmenu";

/**
 * Back and Forward, with the platform's shortcuts. The window has no browser
 * controls, so these give every page that the app opens a way back.
 */
function historyItems(
  dependencies: MenuDependencies,
  platform: NodeJS.Platform,
): MenuItem[] {
  const mac = platform === "darwin";
  return [
    dependencies.item({ type: "separator" }),
    dependencies.item({
      label: "Back",
      accelerator: mac ? "Command+[" : "Alt+Left",
      click: () => {
        const history = dependencies.focusedHistory();
        if (history?.canGoBack()) history.goBack();
      },
    }),
    dependencies.item({
      label: "Forward",
      accelerator: mac ? "Command+]" : "Alt+Right",
      click: () => {
        const history = dependencies.focusedHistory();
        if (history?.canGoForward()) history.goForward();
      },
    }),
  ];
}

/** The View menu: the Mac zoom commands align the window buttons. */
function viewItems(
  view: MenuItem | undefined,
  dependencies: MenuDependencies,
  platform: NodeJS.Platform,
): MenuItem[] {
  const children = view?.submenu?.items ?? [];
  if (platform !== "darwin") return children;
  return children.map((child) => {
    const zoom = zoomMenuItem(child.role, dependencies.focusedWindow);
    return zoom ? dependencies.item(zoom) : child;
  });
}

/**
 * Keep the platform menu and align the native Mac buttons on zoom.
 * Add Back and Forward to View, and add the update action to Help, disabled
 * when updates are unavailable. A missing View or Help menu is added.
 * Electron ignores items added to a menu after it is set, so the menu is
 * always built again and set.
 */
export function installMenu(
  dependencies: MenuDependencies,
  updates: { available: boolean; check(): unknown },
  platform: NodeJS.Platform,
): void {
  const menu = dependencies.current();
  if (!menu) return;
  const items = [...menu.items];
  const viewIndex = items.findIndex(isView);
  const view = items[viewIndex];
  const viewItem = dependencies.item({
    role: "viewMenu",
    ...(view?.label ? { label: view.label } : {}),
    submenu: dependencies.build([
      ...viewItems(view, dependencies, platform),
      ...historyItems(dependencies, platform),
    ]),
  });
  if (viewIndex === -1) items.push(viewItem);
  else items[viewIndex] = viewItem;
  const check = dependencies.item({
    label: "Check for updates",
    enabled: updates.available,
    click: () => void updates.check(),
  });
  const index = items.findIndex(isHelp);
  const help = items[index];
  const helpItem = dependencies.item({
    role: "help",
    ...(help?.label ? { label: help.label } : {}),
    submenu: dependencies.build([...(help?.submenu?.items ?? []), check]),
  });
  if (index === -1) items.push(helpItem);
  else items[index] = helpItem;
  dependencies.set(dependencies.build(items));
}
