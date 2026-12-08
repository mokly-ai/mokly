/**
 * The hold of Inspect, under the canvas selection contract: in Inspect a
 * frame's page takes no click and no focus until the frame's mount is ready
 * and its newest `inspect` call has applied the Inspect state. One test
 * holds the document that replaces a frame's page after a live prop edit,
 * and the other loads another document in a frame, which ends its mount
 * until Back mounts the frame again.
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
 * moves into the page wherever the page takes focus.
 */
async function expectHeld(
  page: Page,
  field: Locator,
  before: Locator,
): Promise<void> {
  const box = (await field.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(field).not.toBeFocused();
  await before.focus();
  await page.keyboard.press("Tab");
  await expect(field).not.toBeFocused();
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

test("in Inspect a frame whose mount a later load ended takes no click and no focus until Back mounts it again", async ({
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
  await expectHeld(page, field, before);
  await untilFrameLoads(frame, (iframe) =>
    iframe.contentWindow!.history.back(),
  );
  await expectTakesInput(page, ["Workspace actions", "Toolbar"], field, before);
});
