import { fileURLToPath } from "node:url";

import type {
  BaseWindow,
  BaseWindowConstructorOptions,
  Point,
  Rectangle,
  WebContents,
  WebContentsView,
  WebContentsViewConstructorOptions,
  WebPreferences,
} from "electron";

import { installTabNumbers } from "./tab-controls.js";
import { readSavedTabs, writeSavedTabs } from "./tab-state.js";
import { createTabs } from "./tabs.js";
import type { TabListState, Tabs } from "./tabs.js";

/** The height of the tab strip, which holds the Mac window buttons. */
export const tabStripHeight = 40;
const buttonHeight = 14;

/** The native buttons sit at the start of the tab strip, centred in its height. */
export const windowButtonPosition: Point = {
  x: 16,
  y: Math.round((tabStripHeight - buttonHeight) / 2),
};

/** Every renderer of the window is isolated. */
const isolated: WebPreferences = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
  allowRunningInsecureContent: false,
};

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The page of each tab gets the desktop preload. */
export const pageWebPreferences: WebPreferences = {
  ...isolated,
  preload: local("./preload.cjs"),
};

export const stripWebPreferences: WebPreferences = {
  ...isolated,
  preload: local("./tab-strip-preload.cjs"),
};

export const stripPage = local("./tab-strip/index.html");

/** What the tab strip draws: the tabs, and whether it clears the Mac buttons. */
export interface TabStripState extends TabListState {
  buttons: boolean;
}

export interface WindowDependencies {
  create(options: BaseWindowConstructorOptions): BaseWindow;
  view(options: WebContentsViewConstructorOptions): WebContentsView;
  readState(): string;
  saveState(value: string): void;
  readTabs(): string;
  saveTabs(value: string): void;
  visible(bounds: Rectangle): boolean;
  /** Install the navigation policy of one page; its popups open tabs. */
  wirePage(
    contents: WebContents,
    open: (url: string, background: boolean) => void,
  ): void;
  warn(error: unknown): void;
}

/** The window, its tabs and its strip. */
export interface DesktopWindow {
  readonly window: BaseWindow;
  readonly tabs: Tabs;
  readonly strip: WebContents;
  /** Whether the window opened the tabs of the last launch. */
  readonly restored: boolean;
}

/** Restore an on-screen rectangle; damaged or disconnected-display state uses the default. */
export function windowBounds(
  dependencies: Pick<WindowDependencies, "readState" | "visible">,
): Rectangle | { width: number; height: number } {
  try {
    const bounds: Rectangle = JSON.parse(dependencies.readState());
    if (
      [bounds.x, bounds.y, bounds.width, bounds.height].every(
        Number.isSafeInteger,
      ) &&
      bounds.width >= 640 &&
      bounds.height >= 480 &&
      dependencies.visible(bounds)
    )
      return bounds;
  } catch {
    /* A first launch has no saved state. */
  }
  return { width: 1280, height: 840 };
}

function readTabs(dependencies: WindowDependencies) {
  try {
    return readSavedTabs(dependencies.readTabs());
  } catch {
    /* A first launch has no saved tabs. */
    return readSavedTabs("");
  }
}

/** One window: a tab strip above one isolated page view for each tab. */
export function createWindow(
  dependencies: WindowDependencies,
  platform: NodeJS.Platform,
): DesktopWindow {
  const mac = platform === "darwin";
  const window = dependencies.create({
    ...windowBounds(dependencies),
    minWidth: 640,
    minHeight: 480,
    title: "Mokly",
    ...(mac
      ? { titleBarStyle: "hidden", trafficLightPosition: windowButtonPosition }
      : {}),
  });
  const width = () => window.getContentSize()[0];
  const strip = dependencies.view({ webPreferences: stripWebPreferences });
  const publish = (state: TabListState) => {
    const buttons = mac && !window.isFullScreen();
    strip.webContents.send("tab-strip:state", { ...state, buttons });
    // The active page names the window, as a single page did before tabs.
    const title = tabs.active()?.view.webContents.getTitle().trim();
    window.setTitle(title || "Mokly");
  };
  const tabs = createTabs({
    create: (open) => {
      const page = dependencies.view({ webPreferences: pageWebPreferences });
      dependencies.wirePage(page.webContents, open);
      installTabNumbers(page.webContents, tabs, platform);
      return page;
    },
    attach: (page) => window.contentView.addChildView(page as WebContentsView),
    detach: (page) =>
      window.contentView.removeChildView(page as WebContentsView),
    area: () => {
      const [width, height] = window.getContentSize();
      return {
        x: 0,
        y: tabStripHeight,
        width,
        height: Math.max(height - tabStripHeight, 0),
      };
    },
    publish,
    empty: () => window.close(),
    warn: dependencies.warn,
  });
  const saved = readTabs(dependencies);
  if (saved.addresses.length === 0) tabs.open();
  saved.addresses.forEach((address, index) =>
    tabs.open(address, { background: index !== saved.active }),
  );
  const stripContents = strip.webContents;
  stripContents.on("will-navigate", (event) => event.preventDefault());
  stripContents.setWindowOpenHandler(() => ({ action: "deny" }));
  stripContents.on("did-finish-load", tabs.publish);
  installTabNumbers(stripContents, tabs, platform);
  window.contentView.addChildView(strip);
  const layout = () => {
    strip.setBounds({ x: 0, y: 0, width: width(), height: tabStripHeight });
    tabs.layout();
  };
  layout();
  void stripContents.loadFile(stripPage).catch(dependencies.warn);
  window.on("resize", layout);
  window.on("enter-full-screen", tabs.publish);
  window.on("leave-full-screen", tabs.publish);
  window.on("close", () => {
    try {
      dependencies.saveState(JSON.stringify(window.getNormalBounds()));
      dependencies.saveTabs(writeSavedTabs(tabs.addresses()));
    } catch (error) {
      dependencies.warn(error);
    }
  });
  window.on("closed", () => {
    tabs.destroy();
    stripContents.close();
  });
  return {
    window,
    tabs,
    strip: stripContents,
    restored: saved.addresses.length > 0,
  };
}
