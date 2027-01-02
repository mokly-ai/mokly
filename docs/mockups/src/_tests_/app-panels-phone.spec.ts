import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { build } from "esbuild";

/*
 * The application's own panels on a phone, over the package's bottom sheet,
 * which no drawing renders. Each panel holds more than the sheet can show, and
 * a touch scrolls to its last control while its bar stays. The page is
 * `phone-panels-page.tsx` of the app, which needs no API.
 */

const repository = resolve(import.meta.dirname, "../../../..");
const app = resolve(repository, "packages/app");
const origin = "http://panels.test/";

/** Where each stylesheet that the app's document links comes from. */
const styles: readonly (readonly [string, string])[] = [
  ["folio/", resolve(repository, "docs/mockups/styles")],
  ["mokly-viewer/", resolve(repository, "node_modules/@mokly/viewer/dist")],
  ["", resolve(app, "public")],
];

let script = "";
test.beforeAll(async () => {
  const { outputFiles } = await build({
    entryPoints: [
      resolve(app, "src/_tests_/viewer/panels/phone-panels-page.tsx"),
    ],
    absWorkingDir: app,
    alias: {
      "@mokly-cloud/tokens": resolve(repository, "packages/tokens/src"),
      "expo-router": resolve(app, "src/_tests_/press-doubles.ts"),
      "react-native": "react-native-web",
    },
    bundle: true,
    define: {
      "process.env": "{}",
      "process.env.NODE_ENV": '"production"',
      __DEV__: "false",
      global: "globalThis",
    },
    jsx: "automatic",
    loader: { ".js": "jsx" },
    mainFields: ["browser", "module", "main"],
    resolveExtensions: [
      ...[".web.tsx", ".web.ts", ".web.js"],
      ...[".tsx", ".ts", ".js", ".json"],
    ],
    tsconfigRaw: "{}",
    write: false,
  });
  script = outputFiles[0]?.text ?? "";
});

/** Open one panel of the page on a phone of this size. */
async function openPanel(
  page: Page,
  panel: string,
  size: { width: number; height: number },
): Promise<Locator> {
  const html = await readFile(resolve(app, "public/index.html"), "utf8");
  await page.route(origin + "**", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (path === "")
      return route.fulfill({ contentType: "text/html", body: html });
    const [prefix, folder] = styles.find(([start]) => path.startsWith(start))!;
    return route.fulfill({ path: resolve(folder, path.slice(prefix.length)) });
  });
  await page.setViewportSize(size);
  await page.goto(origin + "#" + panel);
  await page.addScriptTag({ content: script });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

/** One touch near the end of the panel that moves its content up. */
async function swipe(page: Page, panel: Locator): Promise<void> {
  const box = await panel.boundingBox();
  if (!box) throw new Error("the panel has no box");
  const x = box.x + box.width / 2;
  const from = box.y + box.height - 24;
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y === undefined ? [] : [{ x, y }],
    });
  await touch("touchStart", from);
  for (const part of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7])
    await touch("touchMove", from - box.height * part);
  await touch("touchEnd");
  await session.detach();
}

/** A long message with a file, in a panel that sends one. */
async function write(panel: Locator): Promise<void> {
  await panel
    .getByRole("textbox")
    .last()
    .fill("A line of the message.\n".repeat(30));
  await panel.locator("input[type=file]").setInputFiles(
    ["first.txt", "second.txt"].map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from("text"),
    })),
  );
  await expect(panel.getByText("second.txt", { exact: true })).toBeVisible();
}

interface PanelCase {
  name: string;
  /** The last row or control of the panel. */
  last: (panel: Locator) => Locator;
  /** Whether the content passes only the sheet of a small phone that types. */
  typing?: boolean;
  fill?: (panel: Locator) => Promise<void>;
  /** What stays above the body: Close, unless the case names another control. */
  bar?: (panel: Locator) => Locator;
}

const option = (name: string) => (panel: Locator) =>
  panel.getByRole("option", { name });
const button = (name: string) => (panel: Locator) =>
  panel.getByRole("button", { name, exact: true });
const menuItem = (name: string) => (panel: Locator) =>
  panel.getByRole("menuitem", { name });

const cases: readonly PanelCase[] = [
  {
    name: "search",
    last: option("Show changes only"),
    bar: (panel) => panel.getByRole("link", { name: "Actions" }),
  },
  { name: "threads", last: option("#81 Last") },
  { name: "history", last: option("Last commit") },
  { name: "screens", last: option("Tour"), typing: true },
  { name: "actions", last: option("Sign out") },
  { name: "projects", last: button("Create workspace") },
  { name: "share", last: button("Last screen") },
  { name: "more", last: menuItem("Sign out"), typing: true },
  { name: "presence", last: menuItem("Last person") },
  { name: "thread-branch", last: option("last-branch"), typing: true },
  {
    name: "new-thread",
    last: button("Create thread"),
    typing: true,
    fill: write,
  },
  { name: "feedback", last: button("Send"), typing: true, fill: write },
  {
    name: "agent-picture",
    last: (panel) => panel.getByRole("img"),
    typing: true,
  },
  { name: "create-key", last: button("Create key"), bar: button("Cancel") },
];

test.describe("the application's panels on a phone", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const { name, last, typing, fill, bar = button("Close") } of cases)
    test(`a touch reaches the last control of ${name}, and the bar stays`, async ({
      page,
    }) => {
      const panel = await openPanel(
        page,
        name,
        typing ? { width: 360, height: 380 } : { width: 390, height: 844 },
      );
      await fill?.(panel);
      // The sheet ends at the end of the window, so what it cuts is past it.
      const pastEnd = async () => {
        const box = await last(panel).boundingBox();
        return box ? box.y + box.height - page.viewportSize()!.height : NaN;
      };
      await expect.poll(pastEnd).toBeGreaterThan(0);
      await expect
        .poll(
          async () => {
            await swipe(page, panel);
            return pastEnd();
          },
          { intervals: [50] },
        )
        .toBeLessThanOrEqual(0);
      await expect(last(panel)).toBeInViewport();
      await expect(bar(panel)).toBeInViewport({ ratio: 1 });
    });
});
