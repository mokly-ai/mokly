import type {
  Menu,
  MenuItem,
  MenuItemConstructorOptions,
  NavigationHistory,
} from "electron";

/** The active tab's history that Back and Forward walk. */
export type MenuHistory = Pick<
  NavigationHistory,
  "canGoBack" | "goBack" | "canGoForward" | "goForward"
>;

/** The tab commands of the window, when a window is open. */
export interface MenuTabs {
  open(): void;
  closeActive(): void;
  cycle(step: 1 | -1): void;
  closeWindow(): void;
}

export interface MenuDependencies {
  current(): Menu | null;
  item(options: MenuItemConstructorOptions): MenuItem;
  build(items: MenuItem[]): Menu;
  set(menu: Menu): void;
  activeHistory(): MenuHistory | null;
  tabs(): MenuTabs | null;
}

const isHelp = (item: MenuItem) =>
  item.role?.toLowerCase() === "help" || /help/i.test(item.label ?? "");

const isView = (item: MenuItem) => item.role?.toLowerCase() === "viewmenu";
const isFile = (item: MenuItem) => item.role?.toLowerCase() === "filemenu";
const isWindow = (item: MenuItem) => item.role?.toLowerCase() === "windowmenu";
/** The default Close command closes the window; Close Tab takes its keys. */
const isClose = (item: MenuItem) => item.role?.toLowerCase() === "close";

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
        const history = dependencies.activeHistory();
        if (history?.canGoBack()) history.goBack();
      },
    }),
    dependencies.item({
      label: "Forward",
      accelerator: mac ? "Command+]" : "Alt+Right",
      click: () => {
        const history = dependencies.activeHistory();
        if (history?.canGoForward()) history.goForward();
      },
    }),
  ];
}

/** One tab command, which does nothing while no window is open. */
function tabItem(
  dependencies: MenuDependencies,
  label: string,
  accelerator: string,
  run: (tabs: MenuTabs) => void,
): MenuItem {
  return dependencies.item({
    label,
    accelerator,
    click: () => {
      const tabs = dependencies.tabs();
      if (tabs) run(tabs);
    },
  });
}

/** New Tab, Close Tab and Close Window start the File menu. */
function fileItems(
  file: MenuItem | undefined,
  dependencies: MenuDependencies,
): MenuItem[] {
  const rest = (file?.submenu?.items ?? []).filter((item) => !isClose(item));
  return [
    tabItem(dependencies, "New Tab", "CommandOrControl+T", (tabs) =>
      tabs.open(),
    ),
    tabItem(dependencies, "Close Tab", "CommandOrControl+W", (tabs) =>
      tabs.closeActive(),
    ),
    tabItem(dependencies, "Close Window", "CommandOrControl+Shift+W", (tabs) =>
      tabs.closeWindow(),
    ),
    ...(rest.length > 0
      ? [dependencies.item({ type: "separator" }), ...rest]
      : []),
  ];
}

/** Next Tab and Previous Tab end the Window menu. */
function windowItems(
  window: MenuItem | undefined,
  dependencies: MenuDependencies,
): MenuItem[] {
  const rest = (window?.submenu?.items ?? []).filter((item) => !isClose(item));
  return [
    ...rest,
    ...(rest.length > 0 ? [dependencies.item({ type: "separator" })] : []),
    tabItem(dependencies, "Next Tab", "Control+Tab", (tabs) => tabs.cycle(1)),
    tabItem(dependencies, "Previous Tab", "Control+Shift+Tab", (tabs) =>
      tabs.cycle(-1),
    ),
  ];
}

/** Put `item` in place of the first item that `matches`, or after `after`. */
function place(
  items: MenuItem[],
  matches: (item: MenuItem) => boolean,
  item: MenuItem,
  at: (items: MenuItem[]) => number,
): void {
  const index = items.findIndex(matches);
  if (index === -1) items.splice(at(items), 0, item);
  else items[index] = item;
}

/** A replacement top-level menu that keeps the role and label of the old one. */
function topLevel(
  dependencies: MenuDependencies,
  role: "fileMenu" | "viewMenu" | "windowMenu" | "help",
  old: MenuItem | undefined,
  items: MenuItem[],
): MenuItem {
  return dependencies.item({
    role,
    ...(old?.label ? { label: old.label } : {}),
    submenu: dependencies.build(items),
  });
}

/**
 * Keep the platform menu. Add the tab commands to File and Window, Back and
 * Forward to View, and the update action to Help, disabled when updates are
 * unavailable. A missing File, View, Window or Help menu is added. Electron
 * ignores items added to a menu after it is set, so the menu is always built
 * again and set.
 */
export function installMenu(
  dependencies: MenuDependencies,
  updates: { available: boolean; check(): unknown },
  platform: NodeJS.Platform,
): void {
  const menu = dependencies.current();
  if (!menu) return;
  const items = [...menu.items];
  const file = items.find(isFile);
  const view = items.find(isView);
  const window = items.find(isWindow);
  const help = items.find(isHelp);
  // On macOS the application menu comes first, and File follows it.
  const firstAfterApp = (list: MenuItem[]) =>
    platform === "darwin" && list[0]?.role?.toLowerCase() === "appmenu" ? 1 : 0;
  const beforeHelp = (list: MenuItem[]) => {
    const index = list.findIndex(isHelp);
    return index === -1 ? list.length : index;
  };
  place(
    items,
    isFile,
    topLevel(dependencies, "fileMenu", file, fileItems(file, dependencies)),
    firstAfterApp,
  );
  place(
    items,
    isView,
    topLevel(dependencies, "viewMenu", view, [
      ...(view?.submenu?.items ?? []),
      ...historyItems(dependencies, platform),
    ]),
    (list) => {
      const index = list.findIndex(isWindow);
      return index === -1 ? beforeHelp(list) : index;
    },
  );
  place(
    items,
    isWindow,
    topLevel(
      dependencies,
      "windowMenu",
      window,
      windowItems(window, dependencies),
    ),
    beforeHelp,
  );
  const check = dependencies.item({
    label: "Check for updates",
    enabled: updates.available,
    click: () => void updates.check(),
  });
  place(
    items,
    isHelp,
    topLevel(dependencies, "help", help, [
      ...(help?.submenu?.items ?? []),
      check,
    ]),
    (list) => list.length,
  );
  dependencies.set(dependencies.build(items));
}
