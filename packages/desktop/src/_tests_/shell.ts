import { createRequire } from "node:module";
import { resolve } from "node:path";

import { _electron, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

import type * as Scratch from "../../../../apps/_tests_/scratch.mjs";
import { catalogueOrigin } from "../../../app/src/_tests_/origins";
import { DESKTOP_ORIGIN } from "../origin.js";
import type { TabStripBridge } from "../tab-strip-bridge.js";

import { keepLog, launchOutput, printCaptureFailure } from "./electron-output";
import { recordFrames } from "./frame-record";

/**
 * A developer asks for the screenshots and a verbose Chromium log.
 * CI sets no MKC_DESKTOP_CAPTURES, so a CI run takes no screenshot.
 */
const capturesRequested = process.env.MKC_DESKTOP_CAPTURES === "1";

// The app harness loads this shared MJS helper through CommonJS. Use the same
// loader so Playwright never tries to register it as both CJS and ESM.
const requireModule = createRequire(import.meta.url);
const { scratchDirectory } = requireModule(
  "../../../../apps/_tests_/scratch.mjs",
) as typeof Scratch;

export function profileDirectory(label: string): string {
  return scratchDirectory(resolve("../../.context/m5", label + "-"));
}

/**
 * Launch the shell with `profile` and wait until its first screen shows.
 * `started` receives the application as soon as it runs, so that its owner
 * can close it also when a later wait fails.
 */
export async function launch(
  profile: string,
  started: (electron: ElectronApplication) => void,
): Promise<ElectronApplication> {
  const output = launchOutput(profile, capturesRequested);
  // Playwright's default loader selects Chromium's basic password store.
  const executablePath: unknown =
    process.platform === "linux" ? requireModule("electron") : undefined;
  if (executablePath !== undefined && typeof executablePath !== "string")
    throw new Error("Electron executable path is unavailable");
  const electron = await _electron.launch({
    executablePath,
    args: [
      ".",
      `--user-data-dir=${profile}`,
      ...output.args,
      ...(process.platform === "linux"
        ? ["--password-store=gnome-libsecret"]
        : []),
    ],
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...output.env,
      MKC_DESKTOP_CATALOGUE_SOURCE: `http://*.localhost:${new URL(catalogueOrigin).port}`,
    },
  });
  started(electron);
  keepLog(electron, output.log);
  const page = await desktopPage(electron);
  // The first document has started, so the record covers each later one.
  await recordFrames(electron, output.frames);
  await expect(page.locator("[data-mkc-screen]").first()).toBeVisible();
  await electron.evaluate(({ BaseWindow }) => {
    BaseWindow.getAllWindows()[0].setBounds({
      x: 20,
      y: 20,
      width: 1440,
      height: 900,
    });
  });
  return electron;
}

/**
 * The page of the first tab that shows a desktop address. The tab strip is a
 * page of the window too, so the first page of the application can be the
 * strip.
 */
export async function desktopPage(
  electron: ElectronApplication,
): Promise<Page> {
  const find = () =>
    electron.windows().find((page) => page.url().startsWith(DESKTOP_ORIGIN));
  await expect.poll(() => find() !== undefined, { timeout: 60_000 }).toBe(true);
  return find()!;
}

/** Capture the real opener boundary without launching a browser outside the test. */
export async function captureOpener(
  electron: ElectronApplication,
): Promise<void> {
  await electron.evaluate(({ shell }) => {
    const state = globalThis as typeof globalThis & { opened: string[] };
    state.opened = [];
    shell.openExternal = async (url) => {
      state.opened.push(url);
    };
  });
}

export function opened(electron: ElectronApplication): Promise<string[]> {
  return electron.evaluate(
    () => (globalThis as typeof globalThis & { opened: string[] }).opened,
  );
}

export async function follow(
  page: Page,
  url: string,
  popup = false,
): Promise<void> {
  await page.evaluate(
    ({ url, popup }) => {
      const link = document.createElement("a");
      link.href = url;
      if (popup) link.target = "_blank";
      document.body.append(link);
      link.click();
      link.remove();
    },
    { url, popup },
  );
}

/** Save a capture on request. On failure, print the error and the Chromium log. */
export async function screenshot(page: Page, name: string): Promise<void> {
  if (!capturesRequested) return;
  try {
    await page.screenshot({
      path: resolve("../../.context/m5", name + ".png"),
    });
  } catch (error) {
    printCaptureFailure(page, name, error);
    throw error;
  }
}

export async function signedInEmail(page: Page, api: string): Promise<string> {
  return page.evaluate(async (origin) => {
    const result = await window.moklyDesktopAuth?.accessToken();
    if (!result?.ok || !result.value) throw new Error("Missing desktop bearer");
    const response = await fetch(origin + "/v1/session", {
      credentials: "omit",
      headers: { Authorization: "Bearer " + result.value },
    });
    if (!response.ok)
      throw new Error(`session read failed: ${response.status}`);
    const body = (await response.json()) as {
      user: { email: string };
      csrfToken?: string;
    };
    if (body.csrfToken !== undefined)
      throw new Error("The bearer session included a CSRF token");
    return body.user.email;
  }, api);
}

/** Deliver an operating-system handoff to the running application's real listener. */
export async function deliverHandoff(
  electron: ElectronApplication,
  address: string,
): Promise<void> {
  await electron.evaluate(({ app }, url) => {
    app.emit("open-url", { preventDefault: () => {} }, url);
  }, address);
}

export async function expectShellSettings(
  electron: ElectronApplication,
): Promise<void> {
  const preferences = await electron.evaluate(({ Menu, webContents }) => {
    // Every renderer of the window: the tab pages and the tab strip.
    const settings = webContents.getAllWebContents().map((contents) =>
      (
        contents as unknown as {
          getLastWebPreferences(): Electron.WebPreferences;
        }
      ).getLastWebPreferences(),
    );
    return {
      settings,
      help: Menu.getApplicationMenu()
        ?.items.find((item) => item.role === "help")
        ?.submenu?.items.map(({ label, enabled }) => ({ label, enabled })),
    };
  });
  expect(preferences.settings.length).toBeGreaterThanOrEqual(2);
  for (const settings of preferences.settings) {
    for (const key of ["contextIsolation", "sandbox", "webSecurity"] as const)
      expect(settings[key]).toBe(true);
    for (const key of [
      "nodeIntegration",
      "webviewTag",
      "allowRunningInsecureContent",
    ] as const)
      expect(settings[key]).toBe(false);
  }
  const page = await desktopPage(electron);
  expect(
    await page.evaluate(() => ({
      auth: Object.keys(window.moklyDesktopAuth ?? {}).sort(),
      strip:
        (window as { moklyTabStrip?: TabStripBridge }).moklyTabStrip ===
        undefined,
    })),
  ).toEqual({
    auth: ["accessToken", "deviceLabel", "exchangeCode", "signOut"],
    strip: true,
  });
  // The strip page gets the tab commands and never the sign-in calls.
  const strip = electron
    .windows()
    .find((candidate) => candidate.url().startsWith("file:"));
  expect(strip).toBeDefined();
  expect(
    await strip!.evaluate(() => ({
      auth: window.moklyDesktopAuth === undefined,
      strip: Object.keys(
        (window as { moklyTabStrip?: TabStripBridge }).moklyTabStrip ?? {},
      ).sort(),
    })),
  ).toEqual({ auth: true, strip: ["close", "onState", "open", "select"] });
  // A development launch keeps the updater off, so its item is disabled.
  expect(preferences.help).toContainEqual({
    label: "Check for updates",
    enabled: false,
  });
}

/** Capture the production logger at its real console boundary. */
export async function expectSafeNavigationDiagnostic(
  electron: ElectronApplication,
): Promise<void> {
  const observed = await electron.evaluate(async ({ app, webContents }) => {
    const secret = "f".repeat(64);
    // The sign-in return loads in the active tab, the only visible page.
    const window = webContents
      .getAllWebContents()
      .find((contents) => contents.getURL().startsWith("mokly-app:"))!;
    const originalLoad = window.loadURL;
    const originalWarn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...arguments_: unknown[]) => {
      warnings.push(arguments_);
    };
    window.loadURL = async (url) => {
      if (url === "about:blank") return;
      throw Object.assign(new Error(`load failed ${url}`, { cause: { url } }), {
        code: "ERR_ABORTED",
        url,
        stack: `Error in ${url}`,
      });
    };
    try {
      app.emit(
        "open-url",
        { preventDefault: () => {} },
        `mokly://auth/desktop/callback?code=${secret}`,
      );
      await new Promise<void>((done) => setImmediate(done));
      return {
        count: warnings.length,
        leaked: JSON.stringify(warnings).includes(secret),
        stringsOnly: warnings.every((values) =>
          values.every((value) => typeof value === "string"),
        ),
      };
    } finally {
      window.loadURL = originalLoad;
      console.warn = originalWarn;
    }
  });
  expect(observed).toEqual({ count: 1, leaked: false, stringsOnly: true });
}
