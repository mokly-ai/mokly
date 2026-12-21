import assert from "node:assert/strict";
import test from "node:test";

import type { Menu, MenuItem, MenuItemConstructorOptions } from "electron";

import { installMenu } from "../menu.js";
import type { MenuHistory, MenuTabs } from "../menu.js";

function item(options: MenuItemConstructorOptions): MenuItem {
  return { ...options } as unknown as MenuItem;
}

function menu(items: MenuItem[]): Menu {
  return {
    items,
    append: (input: MenuItem) => {
      items.push(input);
    },
  } as unknown as Menu;
}

let checks = 0;

/** Install the menu over the given top-level items and return the set menu. */
function install(
  items: MenuItem[],
  platform: NodeJS.Platform,
  available: boolean,
  history: MenuHistory | null = null,
  tabs: MenuTabs | null = null,
): Menu {
  checks = 0;
  let installed: Menu | undefined;
  installMenu(
    {
      current: () => menu([...items]),
      item,
      build: menu,
      // Electron shows a menu as it is when it is set, so copy its lists then.
      set: (value: Menu) => {
        installed = menu(
          value.items.map((entry) =>
            entry.submenu
              ? ({
                  ...entry,
                  submenu: menu([...entry.submenu.items]),
                } as MenuItem)
              : entry,
          ),
        );
      },
      activeHistory: () => history,
      tabs: () => tabs,
    },
    {
      available,
      check: () => {
        checks++;
      },
    },
    platform,
  );
  assert.ok(installed, "the menu is set again");
  return installed;
}

for (const platform of ["darwin", "linux"] as const) {
  test(`the ${platform} menu keeps the platform View items and adds Back and Forward`, () => {
    const reload = item({ role: "reload" });
    const separator = item({ type: "separator" });
    const zoom = item({ role: "zoomIn" });
    const view = item({
      role: "viewMenu",
      label: "View",
      submenu: menu([reload, separator, zoom]),
    });
    const installed = install([view], platform, true);
    const children = installed.items.find((entry) => entry.role === "viewMenu")!
      .submenu!.items;
    assert.deepEqual(children.slice(0, 3), [reload, separator, zoom]);
    assert.deepEqual(
      children.slice(3).map(({ type, label }) => ({ type, label })),
      [
        { type: "separator", label: undefined },
        { type: undefined, label: "Back" },
        { type: undefined, label: "Forward" },
      ],
    );
  });

  test(`the ${platform} menu gives Close Tab the Close keys and adds the tab commands`, () => {
    const close = item({ role: "close" });
    const quit = item({ role: "quit" });
    const minimize = item({ role: "minimize" });
    const app = item({ role: "appMenu" });
    const file = item({
      role: "fileMenu",
      label: "File",
      submenu: menu([close, quit]),
    });
    const window = item({
      role: "windowMenu",
      submenu: menu([minimize, close]),
    });
    const calls: string[] = [];
    const tabs: MenuTabs = {
      open: () => calls.push("open"),
      closeActive: () => calls.push("close"),
      cycle: (step) => calls.push(`cycle ${step}`),
      closeWindow: () => calls.push("window"),
    };
    const installed = install([app, file, window], platform, true, null, tabs);
    assert.deepEqual(
      installed.items.map(({ role }) => role),
      ["appMenu", "fileMenu", "viewMenu", "windowMenu", "help"],
    );
    const fileItems = installed.items[1].submenu!.items;
    assert.equal(installed.items[1].label, "File");
    assert.deepEqual(
      fileItems.map(
        ({ label, accelerator, type }) => label ?? type ?? accelerator,
      ),
      ["New Tab", "Close Tab", "Close Window", "separator", undefined],
    );
    assert.equal(fileItems[4], quit);
    assert.deepEqual(
      fileItems.slice(0, 3).map(({ accelerator }) => accelerator),
      ["CommandOrControl+T", "CommandOrControl+W", "CommandOrControl+Shift+W"],
    );
    const windowItems = installed.items[3].submenu!.items;
    assert.equal(windowItems[0], minimize);
    assert.equal(windowItems.includes(close), false);
    assert.deepEqual(
      windowItems
        .slice(1)
        .map(({ label, accelerator }) => [label, accelerator]),
      [
        [undefined, undefined],
        ["Next Tab", "Control+Tab"],
        ["Previous Tab", "Control+Shift+Tab"],
      ],
    );
    for (const entry of [...fileItems.slice(0, 3), ...windowItems.slice(2)])
      entry.click();
    assert.deepEqual(calls, ["open", "close", "window", "cycle 1", "cycle -1"]);
  });

  test(`the ${platform} tab commands do nothing without a window`, () => {
    const installed = install([], platform, true);
    const file = installed.items.find((entry) => entry.role === "fileMenu");
    assert.equal(installed.items[0], file);
    for (const entry of file!.submenu!.items) entry.click();
  });

  test(`the ${platform} menu adds a Help menu with the update check when the default menu has none`, () => {
    const installed = install([item({ role: "fileMenu" })], platform, true);
    assert.deepEqual(
      installed.items.map(({ role }) => role),
      ["fileMenu", "viewMenu", "windowMenu", "help"],
    );
    const help = installed.items[3];
    assert.equal(help.role, "help");
    assert.deepEqual(
      help.submenu!.items.map(({ label, enabled }) => ({ label, enabled })),
      [{ label: "Check for updates", enabled: true }],
    );
    help.submenu!.items[0].click();
    assert.equal(checks, 1);
  });

  test(`the ${platform} menu appends the update check to an existing Help menu`, () => {
    const learn = item({ label: "Learn More" });
    const helpItems = [learn];
    const installed = install(
      [item({ role: "help", label: "Help", submenu: menu(helpItems) })],
      platform,
      false,
    );
    assert.equal(installed.items.length, 4);
    assert.equal(installed.items[3].label, "Help");
    assert.deepEqual(helpItems, [learn]);
    assert.deepEqual(
      installed.items[3].submenu!.items.map(({ label, enabled }) => ({
        label,
        enabled,
      })),
      [
        { label: "Learn More", enabled: undefined },
        { label: "Check for updates", enabled: false },
      ],
    );
  });
}

for (const platform of ["darwin", "linux"] as const) {
  test(`the ${platform} menu walks the active tab's history with Back and Forward`, () => {
    const steps: string[] = [];
    let back = false;
    let forward = true;
    const installed = install([], platform, true, {
      canGoBack: () => back,
      goBack: () => {
        steps.push("back");
      },
      canGoForward: () => forward,
      goForward: () => {
        steps.push("forward");
      },
    });
    const view = installed.items.find((entry) => entry.role === "viewMenu");
    const [backItem, forwardItem] = view!.submenu!.items.slice(-2);
    assert.deepEqual(
      [backItem, forwardItem].map(({ label, accelerator }) => ({
        label,
        accelerator,
      })),
      platform === "darwin"
        ? [
            { label: "Back", accelerator: "Command+[" },
            { label: "Forward", accelerator: "Command+]" },
          ]
        : [
            { label: "Back", accelerator: "Alt+Left" },
            { label: "Forward", accelerator: "Alt+Right" },
          ],
    );
    // A window with nowhere to go keeps its page.
    backItem.click();
    forwardItem.click();
    back = true;
    forward = false;
    backItem.click();
    forwardItem.click();
    assert.deepEqual(steps, ["forward", "back"]);
  });
}
