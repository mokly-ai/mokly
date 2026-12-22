import { EventEmitter } from "node:events";

import type { App } from "electron";

import type {
  DesktopLifecycleDependencies,
  LifecycleWindow,
} from "../lifecycle.js";
import { createTabs } from "../tabs.js";
import type { Tabs } from "../tabs.js";

import { tabsFixture } from "./tab-fixture.js";
import type { TestContents, TestView } from "./tab-fixture.js";

export function deferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

export class TestWindow extends EventEmitter {
  destroyed = false;
  minimized = false;
  restores = 0;
  focuses = 0;
  shows = 0;
  isDestroyed() {
    return this.destroyed;
  }
  isMinimized() {
    return this.minimized;
  }
  restore() {
    this.minimized = false;
    this.restores++;
  }
  focus() {
    this.focuses++;
  }
  show() {
    this.shows++;
  }
  close() {
    this.destroyed = true;
    this.emit("closed");
  }
}

/** A window with real tabs over test page views. */
export interface FixtureWindow {
  window: TestWindow;
  tabs: Tabs;
  views: TestView[];
  restored: boolean;
  /** The first page renderer, which an unrestored window opens empty. */
  page: TestContents;
}

export function lifecycleFixture(platform = "darwin") {
  const app = new EventEmitter();
  const ready = deferred();
  const windows: FixtureWindow[] = [];
  const errors: unknown[] = [];
  let quits = 0;
  let prepare = () => {};
  let saved: string[] = [];
  let decorate: (contents: TestContents) => void = () => {};
  const dependencies: DesktopLifecycleDependencies = {
    app: Object.assign(app, {
      requestSingleInstanceLock: () => true,
      quit: () => {
        quits++;
      },
      whenReady: () => ready.promise,
    }) as unknown as DesktopLifecycleDependencies["app"],
    platform,
    arguments: [],
    prepare: () => prepare(),
    createWindow: () => {
      const tabFixture = tabsFixture();
      const create = tabFixture.dependencies.create;
      tabFixture.dependencies.create = (open) => {
        const view = create(open);
        decorate(view.webContents as TestContents);
        return view;
      };
      const tabs = createTabs(tabFixture.dependencies);
      if (saved.length === 0) tabs.open();
      for (const address of saved) tabs.open(address);
      const window = new TestWindow();
      const created: FixtureWindow = {
        window,
        tabs,
        views: tabFixture.views,
        restored: saved.length > 0,
        page: tabFixture.views[0].webContents,
      };
      windows.push(created);
      return created as unknown as LifecycleWindow;
    },
    updates: () => ({ available: false, check: () => {}, stop: () => {} }),
    menu: () => {},
    warn: (error) => {
      errors.push(error);
    },
  };
  return {
    app: app as EventEmitter & Pick<App, "quit">,
    ready,
    windows,
    errors,
    dependencies,
    quits: () => quits,
    prepare: (callback: () => void) => {
      prepare = callback;
    },
    decorate: (callback: (contents: TestContents) => void) => {
      decorate = callback;
    },
    /** The addresses that the next window restores. */
    restore: (addresses: string[]) => {
      saved = addresses;
    },
  };
}

/** Drain promise continuations by event order, without a clock assertion. */
export async function settled(): Promise<void> {
  for (let turn = 0; turn < 6; turn++) await Promise.resolve();
}
