import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type {
  BaseWindow,
  BaseWindowConstructorOptions,
  WebContentsView,
  WebContentsViewConstructorOptions,
} from "electron";

import { createWindow, tabStripHeight, windowBounds } from "../window.js";
import type { WindowDependencies } from "../window.js";

import { TestView } from "./tab-fixture.js";

const bounds = { x: 50, y: 60, width: 1000, height: 700 };
test("the window restores valid visible bounds and recovers from missing or off-screen state", () => {
  assert.deepEqual(
    windowBounds({
      readState: () => JSON.stringify(bounds),
      visible: () => true,
    }),
    bounds,
  );
  for (const readState of [
    () => "invalid",
    () => "{}",
    () => JSON.stringify({ ...bounds, width: -1 }),
    () => {
      throw new Error("missing");
    },
  ]) {
    assert.deepEqual(windowBounds({ readState, visible: () => true }), {
      width: 1280,
      height: 840,
    });
  }
  assert.deepEqual(
    windowBounds({
      readState: () => JSON.stringify(bounds),
      visible: () => false,
    }),
    { width: 1280, height: 840 },
  );
});

/** A window and its views, recording the calls of the shell. */
function windowFixture(saved = "") {
  const window = Object.assign(new EventEmitter(), {
    fullScreen: false,
    closes: 0,
    title: "",
    setTitle: (title: string) => {
      window.title = title;
    },
    children: [] as unknown[],
    contentView: {
      addChildView(view: unknown) {
        window.children.push(view);
      },
      removeChildView(view: unknown) {
        window.children.splice(window.children.indexOf(view), 1);
      },
    },
    getContentSize: () => [1000, 700],
    getNormalBounds: () => bounds,
    isFullScreen: () => window.fullScreen,
    close: () => {
      window.closes++;
    },
  });
  const views: {
    options: WebContentsViewConstructorOptions;
    view: TestView;
  }[] = [];
  const stripContents = Object.assign(new EventEmitter(), {
    id: 999,
    sent: [] as unknown[],
    files: [] as string[],
    closed: false,
    send: (_channel: string, state: unknown) => stripContents.sent.push(state),
    setWindowOpenHandler: (handler: () => unknown) => handler(),
    loadFile: async (path: string) => {
      stripContents.files.push(path);
    },
    close: () => {
      stripContents.closed = true;
    },
  });
  const wired: number[] = [];
  const saves: Record<string, string> = {};
  let options: BaseWindowConstructorOptions | undefined;
  const dependencies: WindowDependencies = {
    create: (input) => {
      options = input;
      return window as unknown as BaseWindow;
    },
    view: (input) => {
      const view = new TestView();
      const strip = input.webPreferences?.preload?.endsWith(
        "tab-strip-preload.cjs",
      );
      if (strip)
        (view as unknown as { webContents: unknown }).webContents =
          stripContents;
      views.push({ options: input, view });
      return view as unknown as WebContentsView;
    },
    readState: () => "{}",
    saveState: (value) => {
      saves.state = value;
    },
    readTabs: () => saved,
    saveTabs: (value) => {
      saves.tabs = value;
    },
    visible: () => true,
    wirePage: (contents) => {
      wired.push(contents.id);
    },
    warn: assert.fail,
  };
  return {
    window,
    views,
    stripContents,
    wired,
    saves,
    dependencies,
    options: () => options,
  };
}

const isolated = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
  allowRunningInsecureContent: false,
};

for (const [platform, frameOptions] of [
  [
    "darwin",
    {
      titleBarStyle: "hidden",
      trafficLightPosition: { x: 16, y: 13 },
    },
  ],
  ["linux", {}],
] as const) {
  test(`the ${platform} window uses its frame options, isolates each renderer and saves bounds and tabs`, () => {
    const fixture = windowFixture();
    const desktop = createWindow(fixture.dependencies, platform);
    assert.deepEqual(fixture.options(), {
      width: 1280,
      height: 840,
      minWidth: 640,
      minHeight: 480,
      title: "Mokly",
      ...frameOptions,
    });
    const [strip, page] = fixture.views;
    assert.deepEqual(page.options.webPreferences, {
      ...isolated,
      preload: fileURLToPath(new URL("../preload.cjs", import.meta.url)),
    });
    assert.deepEqual(strip.options.webPreferences, {
      ...isolated,
      preload: fileURLToPath(
        new URL("../tab-strip-preload.cjs", import.meta.url),
      ),
    });
    assert.equal(desktop.restored, false);
    assert.equal(desktop.tabs.count(), 1);
    assert.deepEqual(fixture.wired, [page.view.webContents.id]);
    assert.deepEqual(page.view.bounds, {
      x: 0,
      y: tabStripHeight,
      width: 1000,
      height: 700 - tabStripHeight,
    });
    assert.deepEqual(strip.view.bounds, {
      x: 0,
      y: 0,
      width: 1000,
      height: tabStripHeight,
    });
    assert.deepEqual(fixture.stripContents.files, [
      fileURLToPath(new URL("../tab-strip/index.html", import.meta.url)),
    ]);
    let prevented = 0;
    fixture.stripContents.emit("will-navigate", {
      preventDefault: () => prevented++,
    });
    assert.equal(prevented, 1, "the strip page never navigates");
    fixture.stripContents.emit("did-finish-load");
    assert.equal(
      (fixture.stripContents.sent.at(-1) as { buttons: boolean }).buttons,
      platform === "darwin",
    );
    fixture.window.fullScreen = true;
    fixture.window.emit("enter-full-screen");
    assert.equal(
      (fixture.stripContents.sent.at(-1) as { buttons: boolean }).buttons,
      false,
      "full screen hides the Mac buttons",
    );
    assert.equal(fixture.window.title, "Mokly");
    page.view.webContents.title = "acme/web · Mokly";
    page.view.webContents.emit("page-title-updated");
    assert.equal(fixture.window.title, "acme/web · Mokly");
    page.view.webContents.url = "mokly-app://desktop/acme";
    fixture.window.emit("close");
    assert.deepEqual(JSON.parse(fixture.saves.state), bounds);
    assert.deepEqual(JSON.parse(fixture.saves.tabs), {
      addresses: ["mokly-app://desktop/acme"],
      active: 0,
    });
    fixture.window.emit("closed");
    assert.equal(page.view.webContents.closed, true);
    assert.equal(fixture.stripContents.closed, true);
  });
}

test("the window restores the last launch's tabs and closes with its last tab", () => {
  const fixture = windowFixture(
    JSON.stringify({
      addresses: ["mokly-app://desktop/acme", "mokly-app://desktop/settings"],
      active: 1,
    }),
  );
  const desktop = createWindow(fixture.dependencies, "linux");
  assert.equal(desktop.restored, true);
  assert.deepEqual(desktop.tabs.addresses(), {
    addresses: ["mokly-app://desktop/acme", "mokly-app://desktop/settings"],
    active: 1,
  });
  fixture.window.emit("resize");
  for (const id of desktop.tabs
    .addresses()
    .addresses.map(
      (_address, index) => fixture.views[index + 1].view.webContents.id,
    ))
    desktop.tabs.close(id);
  assert.equal(fixture.window.closes, 1);
});
