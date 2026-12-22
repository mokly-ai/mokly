import { EventEmitter } from "node:events";

import type { Rectangle } from "electron";

import type { PageView, TabListState, TabsDependencies } from "../tabs.js";

let nextId = 1;

/** A page renderer that records what the shell asks of it. */
export class TestContents extends EventEmitter {
  readonly id = nextId++;
  url = "";
  title = "";
  loading = false;
  urls: string[] = [];
  focuses = 0;
  reloads = 0;
  clears = 0;
  closed = false;
  loadingResult?: (url: string) => Promise<void>;
  navigationHistory = {
    clear: () => {
      this.clears++;
    },
    canGoBack: () => false,
    goBack: () => {},
    canGoForward: () => false,
    goForward: () => {},
  };
  loadURL(url: string) {
    this.urls.push(url);
    this.url = url;
    return this.loadingResult?.(url) ?? Promise.resolve();
  }
  getURL() {
    return this.url;
  }
  getTitle() {
    return this.title;
  }
  isLoading() {
    return this.loading;
  }
  focus() {
    this.focuses++;
  }
  reload() {
    this.reloads++;
  }
  close() {
    this.closed = true;
  }
}

export class TestView implements PageView {
  readonly webContents = new TestContents();
  bounds?: Rectangle;
  visible = true;
  setBounds(bounds: Rectangle) {
    this.bounds = bounds;
  }
  setVisible(visible: boolean) {
    this.visible = visible;
  }
}

/** Dependencies of a tab set, with the views, popups and states it made. */
export function tabsFixture() {
  const views: TestView[] = [];
  const attached: TestView[] = [];
  const states: TabListState[] = [];
  const popups: ((url: string, background: boolean) => void)[] = [];
  const errors: unknown[] = [];
  let empties = 0;
  let area: Rectangle = { x: 0, y: 40, width: 800, height: 560 };
  const dependencies: TabsDependencies = {
    create: (open) => {
      const view = new TestView();
      views.push(view);
      popups.push(open);
      return view;
    },
    attach: (view) => {
      attached.push(view as TestView);
    },
    detach: (view) => {
      attached.splice(attached.indexOf(view as TestView), 1);
    },
    area: () => area,
    publish: (state) => {
      states.push(state);
    },
    empty: () => {
      empties++;
    },
    warn: (error) => {
      errors.push(error);
    },
  };
  return {
    dependencies,
    views,
    attached,
    states,
    popups,
    errors,
    empties: () => empties,
    last: () => states.at(-1),
    resize: (next: Rectangle) => {
      area = next;
    },
  };
}
