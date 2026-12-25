/**
 * The switch between two screens on the example Serve host. Each frame keeps
 * its `<iframe>` element and shows the old page, with no change on screen and
 * no input, until the new page is ready. A switch from the catalogue, from a
 * link in a frame, to a variant, and through Back and Forward each adds one
 * entry to the history or moves in it. The page's clock is paused, so no
 * frame becomes late while a test holds a page.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  anyDrawnSelection,
  openWelcome,
  WELCOME,
} from "./canvas_selection_actions.js";
import { chooseLayer, markedLayer } from "./layers_actions.js";
import {
  changedPixels,
  expectShown,
  frameElement,
  historyLength,
  hold,
  sameElement,
  shownAddress,
  shownHeading,
} from "./screen_switch_actions.js";
import {
  canvasFrame,
  chooseScheme,
  NARROW_WINDOW,
} from "./workspace_actions.js";

const SCREENS = "/static/mokly-generated/example/screens";
const DETAILS = "/view/example/screens/details/";
const SETTINGS = "/view/example/screens/workspace-settings/";
const WELCOME_HEADING = "Welcome to Mokly";
const DETAILS_HEADING = "Example catalogue details";

/** Pause the page's clock, so only a test moves its timers. */
async function pauseClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
}

/** The catalogue's link to the screen at `href`. */
const catalogueLink = (page: Page, href: string) =>
  page.locator(`a[href="${href}"]`).first();

test("a frame keeps its element and paints the old page, with no input, until the new screen's page is ready, and Back and Forward reuse it", async ({
  page,
}) => {
  await pauseClock(page);
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  expect(await shownHeading(element)).toBe(WELCOME_HEADING);
  // The page inside the frame's edge, whose last pixel blends with the
  // frame's surface.
  const box = await frame.boundingBox();
  if (!box) throw new Error("No frame box");
  const clip = {
    x: box.x + 1,
    y: box.y + 1,
    width: box.width - 2,
    height: box.height - 2,
  };
  const before = await page.screenshot({ clip });
  const entries = await historyLength(page);
  const held = await hold(page, `**${SCREENS}/details/index.desktop.html`);

  await catalogueLink(page, DETAILS).click();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await expect.poll(() => held.length).toBe(1);
  // The same element still paints the old page, as before the click.
  expect(await sameElement(frame, element)).toBe(true);
  expect(await shownHeading(element)).toBe(WELCOME_HEADING);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");
  expect(await frame.boundingBox()).toEqual(box);
  expect(
    await changedPixels(page, before, await page.screenshot({ clip })),
  ).toBe(0);
  // A press on a link of the old page goes nowhere.
  const link = frame
    .contentFrame()
    .getByRole("link", { name: "Read the handbook", exact: true });
  const target = await link.boundingBox();
  if (!target) throw new Error("No link box");
  await page.mouse.click(
    target.x + target.width / 2,
    target.y + target.height / 2,
  );
  expect(await shownAddress(element)).toBe(
    `${SCREENS}/welcome/index.desktop.html`,
  );
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));

  await held[0]!.continue();
  await page.unrouteAll();
  await expectShown(frame, element, DETAILS_HEADING);
  expect(await historyLength(page)).toBe(entries + 1);

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`, "u"));
  await expectShown(frame, element, WELCOME_HEADING);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await expectShown(frame, element, DETAILS_HEADING);
  expect(await historyLength(page)).toBe(entries + 1);
});

test("a link in a frame and a variant switch each keep the frame's element and add one history entry", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  const entries = await historyLength(page);

  await frame
    .contentFrame()
    .getByRole("link", { name: "Open the details screen", exact: true })
    .click();
  await expect(page).toHaveURL(/\/view\/example\/screens\/details\//u);
  await expectShown(frame, element, DETAILS_HEADING);
  await frame
    .contentFrame()
    .getByRole("link", { name: "Return to welcome", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`, "u"));
  await expectShown(frame, element, WELCOME_HEADING);
  await page.locator(`a[href="${WELCOME}empty/"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}empty/$`, "u"));
  await expectShown(frame, element, "Create your first workspace");
  expect(await historyLength(page)).toBe(entries + 3);
});

test("in the compact layout, the picked frame stays picked and keeps its element at a switch", async ({
  page,
}) => {
  await page.setViewportSize(NARROW_WINDOW);
  await page.goto(WELCOME);
  await chooseScheme(page, "dark");
  const frame = page.locator(canvasFrame("mobile", "dark"));
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const element = await frameElement(frame);
  await frame
    .contentFrame()
    .getByRole("link", { name: "Open the details screen", exact: true })
    .click();
  await expect(page).toHaveURL(/\/view\/example\/screens\/details\//u);
  await expect(frame).toBeVisible();
  await expectShown(frame, element, "Details");
});

test("the Inspect selection and the live edits of one screen go at the click that opens another", async ({
  page,
}) => {
  await openWelcome(page);
  await chooseLayer(page, "Action · details");
  await page.getByRole("tab", { name: "Props", exact: true }).click();
  const props = page.getByRole("tabpanel", { name: "Props", exact: true });
  const frame = page.locator(canvasFrame("desktop"));
  await props.getByRole("textbox", { name: "Label" }).fill("Learn more");
  await expect(
    frame.contentFrame().getByText("Learn more", { exact: true }),
  ).toBeVisible();
  await expect(anyDrawnSelection(page)).toHaveCount(1);
  const held = await hold(page, `**${SCREENS}/details/index.desktop.html`);

  await catalogueLink(page, DETAILS).click();
  await expect.poll(() => held.length).toBe(1);
  await expect(anyDrawnSelection(page)).toHaveCount(0);
  await expect(markedLayer(page)).toHaveCount(0);
  await held[0]!.continue();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`, "u"));
  await expect(
    frame.contentFrame().getByText("View details", { exact: true }),
  ).toBeVisible();
  await expect(anyDrawnSelection(page)).toHaveCount(0);
  await chooseLayer(page, "Action · details");
  await page.getByRole("tab", { name: "Props", exact: true }).click();
  await expect(props.getByRole("textbox", { name: "Label" })).toHaveValue(
    "View details",
  );
});

test("quick switches end at the last screen, and the page of a screen in between never shows or fails", async ({
  page,
}) => {
  await pauseClock(page);
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  const details = await hold(page, `**${SCREENS}/details/index.desktop.html`);
  const settings = await hold(
    page,
    `**${SCREENS}/workspace-settings/index.desktop.html`,
  );

  await catalogueLink(page, DETAILS).click();
  await expect.poll(() => details.length).toBe(1);
  await catalogueLink(page, SETTINGS).click();
  await expect(page).toHaveURL(new RegExp(`${SETTINGS}$`, "u"));
  await expect.poll(() => settings.length).toBe(1);
  await details[0]!.continue();
  expect(await sameElement(frame, element)).toBe(true);
  await expect(page.locator("[data-mokly-stage] [role=alert]")).toHaveCount(0);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");
  expect(await shownHeading(element)).not.toBe(DETAILS_HEADING);

  await settings[0]!.continue();
  await expectShown(frame, element, "Workspace settings");
  await expect(page.locator("[data-mokly-stage] [role=alert]")).toHaveCount(0);
});

test("after a quick switch past a held page, Back ends the frame on that page", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  const details = await hold(page, `**${SCREENS}/details/index.desktop.html`);

  await catalogueLink(page, DETAILS).click();
  await expect.poll(() => details.length).toBe(1);
  await catalogueLink(page, SETTINGS).click();
  await expectShown(frame, element, "Workspace settings");
  await details[0]!.continue();
  await page.unrouteAll();

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await expectShown(frame, element, DETAILS_HEADING);
});
