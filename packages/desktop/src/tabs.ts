import type { NavigationHistory, Rectangle } from "electron";

/** The part of a page view's renderer that the tab set drives. */
export interface PageContents {
  readonly id: number;
  readonly navigationHistory: Pick<
    NavigationHistory,
    "clear" | "canGoBack" | "goBack" | "canGoForward" | "goForward"
  >;
  loadURL(url: string): Promise<unknown>;
  reload(): void;
  getURL(): string;
  getTitle(): string;
  isLoading(): boolean;
  focus(): void;
  close(): void;
  on(event: TabEvent, listener: () => void): unknown;
  on(
    event: "did-navigate",
    listener: (event: unknown, url: string) => void,
  ): unknown;
  on(
    event: "did-navigate-in-page",
    listener: (event: unknown, url: string, main: boolean) => void,
  ): unknown;
}

type TabEvent = "page-title-updated" | "did-start-loading" | "did-stop-loading";

/** One isolated page view in the window. */
export interface PageView {
  readonly webContents: PageContents;
  setBounds(bounds: Rectangle): void;
  setVisible(visible: boolean): void;
}

export interface Tab {
  readonly id: number;
  readonly view: PageView;
  readonly opener?: Tab;
}

/** What the tab strip draws. */
export interface TabListState {
  tabs: { id: number; title: string; loading: boolean }[];
  active: number | undefined;
}

export interface TabsDependencies {
  /** A new page view whose own popups open tabs through `open`. */
  create(open: (url: string, background: boolean) => void): PageView;
  attach(view: PageView): void;
  detach(view: PageView): void;
  /** The window area below the tab strip. */
  area(): Rectangle;
  publish(state: TabListState): void;
  /** The last tab closed. */
  empty(): void;
  warn(error: unknown): void;
}

export type TabNavigation = (tab: Tab, url: string) => void;

/** A page title without the product name that every app title ends with. */
export function tabTitle(title: string): string {
  return title.replace(/\s+·\s+Mokly$/, "").trim() || "Mokly";
}

/** The ordered tabs of one window and the one tab that shows. */
export function createTabs(dependencies: TabsDependencies) {
  const tabs: Tab[] = [];
  const listeners = new Set<TabNavigation>();
  let active: Tab | undefined;

  const publish = () =>
    dependencies.publish({
      tabs: tabs.map(({ id, view }) => ({
        id,
        title: tabTitle(view.webContents.getTitle()),
        loading: view.webContents.isLoading(),
      })),
      active: active?.id,
    });

  const show = (tab: Tab) => {
    active = tab;
    for (const each of tabs) each.view.setVisible(each === tab);
    tab.view.webContents.focus();
    publish();
  };

  /** A tab that a page opens goes after its opener and its earlier tabs. */
  const position = (opener: Tab | undefined) => {
    if (!opener || !tabs.includes(opener)) return tabs.length;
    let index = tabs.indexOf(opener) + 1;
    while (index < tabs.length && tabs[index].opener === opener) index++;
    return index;
  };

  const navigated = (tab: Tab, url: string) => {
    for (const listener of listeners) listener(tab, url);
  };

  const open = (
    url?: string,
    options: { background?: boolean; opener?: Tab } = {},
  ): Tab => {
    const created: { tab?: Tab } = {};
    const view = dependencies.create((target, background) =>
      open(target, { background, opener: created.tab }),
    );
    const tab: Tab = { id: view.webContents.id, view, opener: options.opener };
    created.tab = tab;
    tabs.splice(position(options.opener), 0, tab);
    view.setBounds(dependencies.area());
    view.setVisible(false);
    dependencies.attach(view);
    for (const event of [
      "page-title-updated",
      "did-start-loading",
      "did-stop-loading",
    ] as const)
      view.webContents.on(event, publish);
    view.webContents.on("did-navigate", (_event, address) =>
      navigated(tab, address),
    );
    view.webContents.on("did-navigate-in-page", (_event, address, main) => {
      if (main) navigated(tab, address);
    });
    if (url) void view.webContents.loadURL(url).catch(dependencies.warn);
    if (options.background && active) publish();
    else show(tab);
    return tab;
  };

  const find = (id: number) => tabs.find((tab) => tab.id === id);

  const close = (id: number) => {
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const [tab] = tabs.splice(index, 1);
    dependencies.detach(tab.view);
    tab.view.webContents.close();
    if (tabs.length === 0) {
      active = undefined;
      publish();
      dependencies.empty();
    } else if (active === tab) show(tabs[Math.min(index, tabs.length - 1)]);
    else publish();
  };

  return {
    open,
    close,
    select(id: number) {
      const tab = find(id);
      if (tab) show(tab);
    },
    /** Tab 1 to 8 by position; 9 is the last tab, as in a browser. */
    selectNumber(number: number) {
      const tab = number === 9 ? tabs.at(-1) : tabs[number - 1];
      if (tab) show(tab);
    },
    /** The next tab for 1 and the previous one for -1, wrapping round. */
    cycle(step: 1 | -1) {
      if (!active) return;
      const index = tabs.indexOf(active);
      show(tabs[(index + step + tabs.length) % tabs.length]);
    },
    active: () => active,
    count: () => tabs.length,
    /** Each tab's address in order, and the position of the active tab. */
    addresses: () => ({
      addresses: tabs.map(({ view }) => view.webContents.getURL()),
      active: active ? tabs.indexOf(active) : 0,
    }),
    layout() {
      const area = dependencies.area();
      for (const { view } of tabs) view.setBounds(area);
    },
    publish,
    /** Reload every tab but the one with `id`, after a sign-out there. */
    reloadOthers(id: number) {
      for (const { view } of tabs)
        if (view.webContents.id !== id) view.webContents.reload();
    },
    onNavigate(listener: TabNavigation) {
      listeners.add(listener);
    },
    /** The window closed: end every renderer without new state. */
    destroy() {
      for (const { view } of tabs.splice(0)) view.webContents.close();
      active = undefined;
    },
  };
}

export type Tabs = ReturnType<typeof createTabs>;
