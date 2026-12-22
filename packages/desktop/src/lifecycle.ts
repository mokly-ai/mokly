import type { App, BaseWindow } from "electron";

import { createHandoff } from "./handoff.js";
import type { HandoffExchange } from "./handoff.js";
import { DESKTOP_ORIGIN } from "./origin.js";
import type { Tab, Tabs } from "./tabs.js";

/** Register delivery before readiness; the OS may send the handoff during startup. */
export function singleInstance(
  app: Pick<App, "requestSingleInstanceLock" | "quit" | "on">,
  receive: (address: string) => boolean,
  focus: () => void,
): boolean {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return false;
  }
  app.on("open-url", (event, address) => {
    event.preventDefault();
    receive(address);
  });
  app.on("second-instance", (_event, arguments_) => {
    for (const address of arguments_) receive(address);
    focus();
  });
  return true;
}

/** macOS retains the app in the Dock; Linux quits after its last window closes. */
export function installLifecycle(
  app: Pick<App, "on" | "quit">,
  platform: string,
  open: () => void,
): void {
  app.on("activate", open);
  app.on("window-all-closed", () => {
    if (platform !== "darwin") app.quit();
  });
}

/** Finish quit even when a pending sign-in request or revocation is slow. */
export function installQuitCleanup(
  app: Pick<App, "on" | "quit">,
  cleanup: () => Promise<void>,
  warn: (error: unknown) => void,
): void {
  let state: "idle" | "waiting" | "finished" = "idle";
  app.on("will-quit", (event) => {
    if (state === "finished") return;
    event.preventDefault();
    if (state === "waiting") return;
    state = "waiting";
    const finish = () => {
      if (state === "finished") return;
      state = "finished";
      clearTimeout(deadline);
      // Electron must finish dispatching the cancelled quit before we call it again.
      setImmediate(() => app.quit());
    };
    const deadline = setTimeout(finish, 5_000);
    void cleanup().catch(warn).finally(finish);
  });
}

/** The part of the window and its tabs that the lifecycle drives. */
export interface LifecycleWindow {
  window: Pick<
    BaseWindow,
    "isDestroyed" | "isMinimized" | "restore" | "show" | "focus"
  > & { on(event: "closed", listener: () => void): unknown };
  tabs: Pick<Tabs, "active" | "open" | "select" | "onNavigate">;
  restored: boolean;
}

export interface DesktopLifecycleDependencies {
  app: Pick<App, "requestSingleInstanceLock" | "quit" | "on" | "whenReady">;
  platform: string;
  arguments: readonly string[];
  prepare(exchange: HandoffExchange): void | Promise<void>;
  createWindow(): LifecycleWindow;
  updates(): { available: boolean; check(): unknown; stop(): void };
  menu(updates: { available: boolean; check(): unknown }): void;
  warn(error: unknown): void;
}

const dashboard = `${DESKTOP_ORIGIN}/dashboard`;

/** Own one window and all OS entry paths. */
export function startDesktop(dependencies: DesktopLifecycleDependencies): void {
  const { app, warn } = dependencies;
  let ready = false;
  let current: LifecycleWindow | undefined;
  /** The tab that the last sign-in return loaded in. */
  let handoffTab: Tab | undefined;
  const queued: string[] = [];
  const focus = ({ window }: LifecycleWindow) => {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  };
  const ensureWindow = (): LifecycleWindow => {
    if (current && !current.window.isDestroyed()) return current;
    const active = dependencies.createWindow();
    current = active;
    active.tabs.onNavigate((tab, url) => {
      if (tab === handoffTab) handoff.navigated(url);
    });
    active.window.on("closed", () => {
      if (current === active) current = undefined;
    });
    return active;
  };
  /** A new window shows the last launch's tabs, or the dashboard. */
  const start = (active: LifecycleWindow) => {
    if (active.restored) return;
    const tab = active.tabs.active() ?? active.tabs.open();
    void tab.view.webContents.loadURL(dashboard).catch(warn);
  };
  const reopen = () => {
    if (!ready) return;
    const missing = !current || current.window.isDestroyed();
    const active = ensureWindow();
    focus(active);
    if (missing) start(active);
  };
  const handoff = createHandoff({
    window: () => {
      const active = ensureWindow();
      // A sign-in return loads in the active tab.
      const tab = active.tabs.active() ?? active.tabs.open();
      handoffTab = tab;
      const contents = tab.view.webContents;
      return {
        load: (url) => contents.loadURL(url),
        focus: () => {
          focus(active);
          active.tabs.select(tab.id);
        },
        clearHistory: () => contents.navigationHistory.clear(),
      };
    },
    warn,
  });
  const receive = (address: string) => {
    if (!ready) {
      queued.push(address);
      return false;
    }
    return handoff.receive(address);
  };
  if (!singleInstance(app, receive, reopen)) return;
  app
    .whenReady()
    .then(async () => {
      await dependencies.prepare(handoff);
      ready = true;
      const active = ensureWindow();
      installLifecycle(app, dependencies.platform, reopen);
      const updates = dependencies.updates();
      dependencies.menu(updates);
      app.on("before-quit", updates.stop);
      const handled = [...queued.splice(0), ...dependencies.arguments].some(
        receive,
      );
      if (!handled) start(active);
    })
    .catch((error) => {
      warn(error);
      app.quit();
    });
}
