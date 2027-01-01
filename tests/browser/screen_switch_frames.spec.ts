/**
 * The switch between two screens on the example Serve host. Each frame loads
 * the new page in a new `<iframe>` element behind the old page's element,
 * which stays as a picture, with no change on screen and no input, until the
 * new page is ready and painted. Then the old element goes. A switch from the
 * catalogue, from a link in a frame, to a variant, and through Back and
 * Forward each adds one entry to the history or moves in it. The page's clock
 * is paused, so no frame becomes late while a test holds a page.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  anyDrawnSelection,
  openWelcome,
  WELCOME,
} from "./canvas_selection_actions.js";
import { chooseLayer, markedLayer } from "./layers_actions.js";
import { hold, letThrough, pauseClock } from "./page_clock.js";
import {
  expectReplaced,
  expectShown,
  frameElement,
  historyLength,
  isPicture,
  PICTURES,
  sameElement,
  shownAddress,
  shownHeading,
} from "./screen_switch_actions.js";
import { changedPixels } from "./screen_switch_pixels.js";
import {
  canvasFrame,
  chooseScheme,
  NARROW_WINDOW,
} from "./workspace_actions.js";

const SCREENS = "/static/mokly-generated/example/screens";
const DETAILS = "/view/example/screens/details/";
const DETAILS_PAGE = `**${SCREENS}/details/index.desktop.html`;
const SETTINGS = "/view/example/screens/workspace-settings/";
const WELCOME_HEADING = "Welcome to Mokly";
const DETAILS_HEADING = "Example catalogue details";

/**
 * Wait until `frame` is ready, then move the paused clock past the animation
 * frames after which the stage takes the frame's page as painted. A live
 * frame's stage can ask for those animation frames after the test reads the
 * state, so the clock moves in short steps until no picture is left. The
 * moves stay far below the delay after which a frame is late.
 */
async function painted(frame: Locator): Promise<void> {
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const page = frame.page();
  await page.clock.runFor(100);
  for (let step = 0; step < 4; step += 1) {
    if ((await page.locator(PICTURES).count()) === 0) return;
    await page.clock.runFor(50);
  }
}

/** The failure note of each frame of the stage. */
const frameFailures = (page: Page) =>
  page
    .locator("[data-mokly-stage]")
    .getByRole("status")
    .filter({ hasText: "This preview could not be loaded." });

/** The catalogue's link to the screen at `href`. */
const catalogueLink = (page: Page, href: string) =>
  page.locator(`a[href="${href}"]`).first();

test("a frame paints the old page as a picture, with no input, over a new element until the new screen's page is ready, and Back and Forward do the same", async ({
  page,
}) => {
  await pauseClock(page);
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  await painted(frame);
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
  const held = await hold(page, DETAILS_PAGE);

  await catalogueLink(page, DETAILS).click();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await expect.poll(() => held.length).toBe(1);
  // The old element is now a picture of the old page, as before the click,
  // over the new page's element.
  expect(await isPicture(page, element)).toBe(true);
  expect(await sameElement(frame, element)).toBe(false);
  expect(await shownHeading(element)).toBe(WELCOME_HEADING);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");
  expect(await frame.boundingBox()).toEqual(box);
  expect(
    await changedPixels(page, before, await page.screenshot({ clip })),
  ).toBe(0);
  // A press on a link of the old page goes nowhere.
  const old = await element.contentFrame();
  if (!old) throw new Error("No old page");
  const link = old.getByRole("link", {
    name: "Read the handbook",
    exact: true,
  });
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

  await letThrough(page, DETAILS_PAGE, held);
  await painted(frame);
  await expectShown(frame, DETAILS_HEADING);
  await expectReplaced(frame, element);
  expect(await historyLength(page)).toBe(entries + 1);

  const details = await frameElement(frame);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`, "u"));
  await painted(frame);
  await expectShown(frame, WELCOME_HEADING);
  await expectReplaced(frame, details);
  const welcome = await frameElement(frame);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await painted(frame);
  await expectShown(frame, DETAILS_HEADING);
  await expectReplaced(frame, welcome);
  expect(await historyLength(page)).toBe(entries + 1);
});

test("a link in a frame and a variant switch each load the new page in a new element and add one history entry", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const welcome = await frameElement(frame);
  const entries = await historyLength(page);

  await frame
    .contentFrame()
    .getByRole("link", { name: "Open the details screen", exact: true })
    .click();
  await expect(page).toHaveURL(/\/view\/example\/screens\/details\//u);
  await expectShown(frame, DETAILS_HEADING);
  await expectReplaced(frame, welcome);
  const details = await frameElement(frame);
  await frame
    .contentFrame()
    .getByRole("link", { name: "Return to welcome", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`, "u"));
  await expectShown(frame, WELCOME_HEADING);
  await expectReplaced(frame, details);
  const back = await frameElement(frame);
  await page.locator(`a[href="${WELCOME}empty/"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${WELCOME}empty/$`, "u"));
  await expectShown(frame, "Create your first workspace");
  await expectReplaced(frame, back);
  expect(await historyLength(page)).toBe(entries + 3);
});

test("in the compact layout, the picked frame stays picked and loads the new page in a new element at a switch", async ({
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
  await expectShown(frame, "Details");
  await expectReplaced(frame, element);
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
  const held = await hold(page, DETAILS_PAGE);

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
  await painted(frame);
  const element = await frameElement(frame);
  const details = await hold(page, DETAILS_PAGE);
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
  // The picture is still the first page's element, and the page of the
  // screen in between has no element of its own any more: the frame holds
  // the picture and the last screen's element only.
  expect(await isPicture(page, element)).toBe(true);
  expect(
    await frame.evaluate(
      (live) => live.parentElement?.querySelectorAll(":scope > iframe").length,
    ),
  ).toBe(2);
  await expect(frameFailures(page)).toHaveCount(0);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");
  expect(await shownHeading(element)).toBe(WELCOME_HEADING);
  await expect(frame.contentFrame().locator("h1")).toHaveCount(0);

  await settings[0]!.continue();
  await painted(frame);
  await expectShown(frame, "Workspace settings");
  await expectReplaced(frame, element);
  await expect(frameFailures(page)).toHaveCount(0);
});

test("after a quick switch past a held page, Back ends the frame on that page", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  const details = await hold(page, DETAILS_PAGE);

  await catalogueLink(page, DETAILS).click();
  await expect.poll(() => details.length).toBe(1);
  await catalogueLink(page, SETTINGS).click();
  await expectShown(frame, "Workspace settings");
  await expectReplaced(frame, element);
  await letThrough(page, DETAILS_PAGE, details);

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${DETAILS}$`, "u"));
  await expectShown(frame, DETAILS_HEADING);
});
