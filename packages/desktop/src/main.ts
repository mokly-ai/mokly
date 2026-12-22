import { readFileSync, writeFileSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

import {
  app,
  autoUpdater as nativeUpdater,
  BaseWindow,
  dialog,
  ipcMain,
  Menu,
  MenuItem,
  net,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  WebContentsView,
} from "electron";
import electronUpdater from "electron-updater";

import { installAuthBridge } from "./auth-ipc.js";
import { contentSecurityPolicy, readConfiguration } from "./config.js";
import { createDesktopAuth } from "./desktop-auth.js";
import { safeDiagnostic } from "./diagnostics.js";
import { exportHandler, registerScheme } from "./export-handler.js";
import { offerApplicationsMove, readOnlyFolder } from "./install-location.js";
import { installQuitCleanup, startDesktop } from "./lifecycle.js";
import { installMenu } from "./menu.js";
import { installNavigation } from "./navigation.js";
import { desktopOAuth } from "./oauth.js";
import { DESKTOP_ORIGIN } from "./origin.js";
import { installPermissions } from "./permissions.js";
import { refreshStore } from "./refresh-store.js";
import { installTabStripIpc } from "./tab-controls.js";
import { startUpdates, updateMode } from "./updates.js";
import { createWindow } from "./window.js";
import type { DesktopWindow } from "./window.js";

const warn = (error: unknown) =>
  console.warn("[desktop]", safeDiagnostic(error));
registerScheme(protocol);
const profile = app.commandLine.getSwitchValue("user-data-dir");
if (profile) app.setPath("userData", profile);
let configuration: ReturnType<typeof readConfiguration>;
let current: DesktopWindow | undefined;
const newTab = `${DESKTOP_ORIGIN}/dashboard`;

startDesktop({
  app,
  platform: process.platform,
  arguments: process.argv,
  warn,
  prepare: async (handoff) => {
    configuration = readConfiguration(
      { read: (path) => readFileSync(path, "utf8"), resolve },
      {
        packaged: app.isPackaged,
        root: app.getAppPath(),
        environment: process.env,
      },
    );
    installPermissions(session.defaultSession);
    protocol.handle(
      "mokly-app",
      exportHandler(
        { resolve, sep, extname, realpath, stat, read: readFile },
        resolve(configuration.directory),
        contentSecurityPolicy(
          configuration.config,
          configuration.catalogueSource,
        ),
      ),
    );
    const apiOrigin = configuration.config.apiOrigin;
    // WebSocket upgrades can still carry a session cookie from an older build.
    await session.defaultSession.cookies
      .remove(apiOrigin, "mkc_session")
      .catch(warn);
    const auth = createDesktopAuth({
      ...desktopOAuth(apiOrigin, (url, init) => net.fetch(url, init)),
      store: refreshStore(
        app.getPath("userData"),
        apiOrigin,
        safeStorage,
        process.platform,
      ),
      now: Date.now,
      warn,
    });
    installAuthBridge(ipcMain, auth, handoff, warn, (sender) =>
      current?.tabs.reloadOthers(sender.id),
    );
    installTabStripIpc(ipcMain, () => current, newTab);
    installQuitCleanup(app, auth.revokeOnQuit, warn);
  },
  createWindow: () => {
    const statePath = resolve(app.getPath("userData"), "window.json");
    const tabsPath = resolve(app.getPath("userData"), "tabs.json");
    const desktop = createWindow(
      {
        create: (options) => new BaseWindow(options),
        view: (options) => new WebContentsView(options),
        readState: () => readFileSync(statePath, "utf8"),
        saveState: (value) => writeFileSync(statePath, value),
        readTabs: () => readFileSync(tabsPath, "utf8"),
        saveTabs: (value) => writeFileSync(tabsPath, value),
        visible: (bounds) =>
          screen
            .getAllDisplays()
            .some(
              ({ workArea }) =>
                bounds.x < workArea.x + workArea.width &&
                bounds.x + bounds.width > workArea.x &&
                bounds.y < workArea.y + workArea.height &&
                bounds.y + bounds.height > workArea.y,
            ),
        wirePage: (contents, open) =>
          installNavigation(contents, configuration.config.appOrigin, {
            openExternal: (url) => shell.openExternal(url),
            load: (url) => contents.loadURL(url),
            openTab: open,
            warn,
          }),
        warn,
      },
      process.platform,
    );
    current = desktop;
    desktop.window.on("closed", () => {
      if (current === desktop) current = undefined;
    });
    return desktop;
  },
  updates: () => {
    const mode = updateMode(
      app.isPackaged,
      configuration.config.updates === true,
      process.platform,
      process.env.APPIMAGE,
    );
    void offerApplicationsMove({
      updates: mode === "install",
      platform: process.platform,
      version: app.getVersion(),
      executable: app.getPath("exe"),
      userData: app.getPath("userData"),
      inApplications: () => app.isInApplicationsFolder(),
      readOnly: (folder) => readOnlyFolder(folder),
      showDialog: (options) => dialog.showMessageBox(options),
      move: () => app.moveToApplicationsFolder(),
      warn,
    });
    return startUpdates(
      {
        updater:
          process.platform === "linux" && !process.env.APPIMAGE
            ? new electronUpdater.DebUpdater()
            : electronUpdater.autoUpdater,
        nativeUpdater:
          process.platform === "darwin" ? nativeUpdater : undefined,
        showDialog: (options) => dialog.showMessageBox(options),
        openExternal: (url) => shell.openExternal(url),
        every: (callback, milliseconds) => {
          const timer = setInterval(callback, milliseconds);
          return () => clearInterval(timer);
        },
        warn,
      },
      mode,
    );
  },
  menu: (updates) =>
    installMenu(
      {
        current: () => Menu.getApplicationMenu(),
        item: (options) => new MenuItem(options),
        build: (items) => Menu.buildFromTemplate(items),
        set: (menu) => Menu.setApplicationMenu(menu),
        activeHistory: () =>
          current?.tabs.active()?.view.webContents.navigationHistory ?? null,
        tabs: () => {
          const desktop = current;
          if (!desktop) return null;
          return {
            open: () => void desktop.tabs.open(newTab),
            closeActive: () => {
              const tab = desktop.tabs.active();
              if (tab) desktop.tabs.close(tab.id);
            },
            cycle: (step) => desktop.tabs.cycle(step),
            closeWindow: () => desktop.window.close(),
          };
        },
      },
      updates,
      process.platform,
    ),
});
