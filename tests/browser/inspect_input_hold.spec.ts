/**
 * The hold of Inspect, under the canvas selection contract: in Inspect a
 * frame's page takes no click and no focus until the frame's mount is ready
 * and its newest `inspect` call has applied the Inspect state. Over such a
 * frame, the wheel pans the canvas and a press keeps the selection, under
 * the active frame rules of the canvas stage contract. One test holds the
 * document that replaces a frame's page after a live prop edit, and the
 * other loads another document in a frame, which ends its mount until Back
 * mounts the frame again.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { frameDocument, openProps } from "./live_props.js";
import { closeServe, serveLiveCatalogue } from "./live_shell_fixture.js";
import { openPanelTab } from "./panel_actions.js";
import { canvasFrame } from "./workspace_actions.js";

/** The frame whose page each test holds, and the frame before it. */
const HELD = canvasFrame("mobile");
const BEFORE = canvasFrame("desktop");

/** A screen with a text prop, a text field, and an instance of the card. */
const HOME = [
  "---",
  "title: Home",
  "useCasePaths: [tour]",
  "props: {label: Hello}",
  "---",
  '<main><h1>{{label}} 1</h1><input aria-label="Note"><ui-card label="From home" count="2" active="false"></ui-card></main>',
  "",
].join("\n");

/** The document of a live edit's render of Home's Mobile frame. */
const MOBILE_RENDER =
  /\/mokly-viewer\/components\/renders\/[^/]+\/static\/mokly-generated\/home\/index\.mobile\.html$/u;

/** The canvas's drawing of a selected instance of `name`. */
const selected = (page: Page, name: string) =>
  page.getByRole("img", {
    name: new RegExp(`^${name} selected, \\d+ by \\d+$`, "u"),
  });

/**
 * Expect the page in the held frame to take no click and no focus. A press
 * on its text field focuses the field wherever the page takes input without
 * the Inspect state, and Tab from the last control of the frame before it
 * moves into the page wherever the page takes focus. A script's focus can
 * enter a held frame, so the Tab starts only once the frame before takes
 * input, which its `<iframe>` shows by losing `inert`.
 */
async function expectHeld(
  page: Page,
  field: Locator,
  before: Locator,
): Promise<void> {
  const box = (await field.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(field).not.toBeFocused();
  await expect(page.locator(BEFORE)).not.toHaveAttribute("inert");
  await before.focus();
  await expect(before).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field).not.toBeFocused();
}

/** The place of the canvas's section on the page, which a pan moves. */
async function sectionY(page: Page): Promise<number> {
  const box = await page
    .locator("[data-mokly-stage] .mbk-canvas-section")
    .boundingBox();
  expect(box).not.toBeNull();
  return Math.round(box!.y);
}

/**
 * Expect the page in the held frame to take a click and focus: a click on
 * `text` selects its instance, `name`, and Tab moves into the page. The
 * click waits until the page under the pointer takes it.
 */
async function expectTakesInput(
  page: Page,
  [text, name]: [string, string],
  field: Locator,
  before: Locator,
): Promise<void> {
  await page.frameLocator(HELD).getByText(text).click();
  await expect(selected(page, name)).toBeVisible();
  await before.focus();
  await page.keyboard.press("Tab");
  await expect(field).toBeFocused();
}

/** Run `step` in the parent page and wait for the frame's next load. */
async function untilFrameLoads(
  frame: Locator,
  step: (iframe: HTMLIFrameElement) => void,
): Promise<void> {
  const loaded = frame.evaluate(
    (iframe: HTMLIFrameElement) =>
      new Promise<void>((resolve) =>
        iframe.addEventListener("load", () => resolve(), { once: true }),
      ),
  );
  await frame.evaluate(step);
  await loaded;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("in Inspect a frame's page takes no click and no focus until its replacement applies the Inspect state", async ({
  page,
}) => {
  const server = await serveLiveCatalogue({
    files: { "specs/home.screen.html": HOME },
  });
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reportRequest = () => {};
  const requested = new Promise<void>((resolve) => {
    reportRequest = resolve;
  });
  const field = page.frameLocator(HELD).getByRole("textbox", { name: "Note" });
  const before = page
    .frameLocator(BEFORE)
    .getByRole("textbox", { name: "Note" });
  try {
    const props = await openProps(page, server.url, { path: "home" });
    await openPanelTab(page, "Inspect");
    await page.route(MOBILE_RENDER, async (route) => {
      reportRequest();
      await released;
      await route.continue();
    });
    // The edit renders each frame again, and the Mobile frame keeps its
    // saved page while its render's document loads.
    await props.getByRole("textbox", { name: "label" }).fill("Edited");
    await requested;
    await expect
      .poll(async () => (await frameDocument(page, "desktop")).text)
      .toContain("Edited 1");
    await expect(page.locator(HELD)).toHaveAttribute(
      "data-mokly-frame-state",
      "loading",
    );
    await expectHeld(page, field, before);
    release();
    await expect
      .poll(async () => (await frameDocument(page, "mobile")).text)
      .toContain("Edited 1");
    await expectTakesInput(page, ["From home", "Card"], field, before);
  } finally {
    release();
    await closeServe(page, server);
  }
});

test("in Inspect a frame whose mount a later load ended passes the wheel to the canvas, keeps the selection, and takes no click and no focus until Back mounts it again", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  await expect(
    page.locator(
      'iframe[data-workspace-frame][data-mokly-frame-state="ready"]',
    ),
  ).toHaveCount(4);
  await openPanelTab(page, "Inspect");
  const field = page
    .frameLocator(HELD)
    .getByRole("textbox", { name: "Workspace name" });
  const before = page
    .frameLocator(BEFORE)
    .getByRole("link", { name: "See the Mokly shell design" });
  // Another resource in the frame, Welcome's dark document, ends the mount.
  const frame = page.locator(HELD);
  await untilFrameLoads(frame, (iframe) => {
    const here = iframe.contentWindow!.location;
    here.assign(here.pathname.replace(/\.html$/u, ".dark.html"));
  });
  // A selection in the Desktop frame stays through a press on the held one.
  await page.frameLocator(BEFORE).getByText("Workspace actions").click();
  await expect(selected(page, "Toolbar")).toBeVisible();
  await expectHeld(page, field, before);
  await expect(selected(page, "Toolbar")).toBeVisible();
  // The wheel over the held frame pans the canvas, and the page keeps its
  // place. Welcome's page is as tall as its frame, so a long page takes its
  // place in history first: the frame has no mount, so it stays held, and
  // Back still returns to its own page.
  await untilFrameLoads(frame, (iframe) =>
    // The step runs in the page, so it names the example's workspace guide
    // itself.
    iframe.contentWindow!.location.replace(
      "/static/mokly-generated/example/workspace-guide/index.html",
    ),
  );
  const scrolled = () =>
    frame.evaluate((iframe: HTMLIFrameElement) => ({
      room:
        iframe.contentDocument!.documentElement.scrollHeight -
        iframe.contentDocument!.documentElement.clientHeight,
      top: iframe.contentWindow!.scrollY,
    }));
  expect((await scrolled()).room).toBeGreaterThan(40);
  const start = await sectionY(page);
  const area = (await frame.boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, 40);
  await expect.poll(() => sectionY(page)).toBe(start - 40);
  expect((await scrolled()).top).toBe(0);
  // Escape in the shell clears the selection, so the last check needs a
  // new one.
  await page.getByRole("tab", { name: "Inspect", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("img", { name: /selected, /u })).toHaveCount(0);
  await untilFrameLoads(frame, (iframe) =>
    iframe.contentWindow!.history.back(),
  );
  await expectTakesInput(page, ["Workspace actions", "Toolbar"], field, before);
});
