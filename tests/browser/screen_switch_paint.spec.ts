/**
 * What a frame paints at a switch between two screens on the example Serve
 * host, whose pages link their stylesheets. While the new page's stylesheet
 * or its document waits, the frame paints the old page unchanged. Once it
 * arrives, the frame shows the new page with no blank picture between. This
 * holds at a first and a second visit, at Back and Forward, for a link in a
 * frame, for a variant, and in the compact layout. The page's clock runs,
 * and no frame becomes late while the new page's read waits.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { openWelcome, WELCOME } from "./canvas_selection_actions.js";
import { runClock } from "./page_clock.js";
import {
  expectPaintedSwitch,
  PICTURES,
  type PaintedSwitch,
} from "./screen_switch_actions.js";
import { canvasFrame, NARROW_WINDOW } from "./workspace_actions.js";

const DETAILS = "/view/example/screens/details/";
const WELCOME_HEADING = "Welcome to Mokly";
const DETAILS_HEADING = "Example catalogue details";
const EMPTY_HEADING = "Create your first workspace";

test.beforeEach(({ page }) => runClock(page));

/** What a test holds of the new page: its stylesheet or its document. */
type Held = "stylesheet" | "document";

/** The read of the new page of `screen` that a test holds. */
function heldRead(
  held: Held,
  screen: string,
  viewport: "desktop" | "mobile" = "desktop",
): string {
  return held === "stylesheet"
    ? `**/${screen.split("/")[0]}.mockup.ts.css`
    : `**/example/screens/${screen}/index.${viewport}.html`;
}

/** Wait until `frame` shows its page of `heading` with no picture over it. */
async function settled(page: Page, frame: Locator, heading: string) {
  await expect(frame.contentFrame().locator("h1").first()).toHaveText(heading);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
}

/** Open the catalogue's link to the screen at `href`. */
const openFromCatalogue = (page: Page, href: string) =>
  page.locator(`a[href="${href}"]`).first().click();

/** Press the link named `name` in the page that `frame` shows. */
const pressInFrame = (frame: Locator, name: string) =>
  frame.contentFrame().getByRole("link", { name, exact: true }).last().click();

const CASES: Record<
  string,
  (page: Page, frame: Locator, held: Held) => Promise<PaintedSwitch>
> = {
  "a first visit": async (page, _frame, held) => ({
    act: () => openFromCatalogue(page, DETAILS),
    held: heldRead(held, "details"),
    heading: DETAILS_HEADING,
  }),
  "a second visit": async (page, frame, held) => {
    await openFromCatalogue(page, DETAILS);
    await settled(page, frame, DETAILS_HEADING);
    return {
      act: () => openFromCatalogue(page, WELCOME),
      held: heldRead(held, "welcome"),
      heading: WELCOME_HEADING,
    };
  },
  Back: async (page, frame, held) => {
    await openFromCatalogue(page, DETAILS);
    await settled(page, frame, DETAILS_HEADING);
    return {
      act: () => page.goBack(),
      held: heldRead(held, "welcome"),
      heading: WELCOME_HEADING,
    };
  },
  Forward: async (page, frame, held) => {
    await openFromCatalogue(page, DETAILS);
    await settled(page, frame, DETAILS_HEADING);
    await page.goBack();
    await settled(page, frame, WELCOME_HEADING);
    return {
      act: () => page.goForward(),
      held: heldRead(held, "details"),
      heading: DETAILS_HEADING,
    };
  },
  "a link in a frame": async (_page, frame, held) => ({
    act: () => pressInFrame(frame, "Open the details screen"),
    held: heldRead(held, "details"),
    heading: DETAILS_HEADING,
  }),
  "a variant": async (page, _frame, held) => ({
    act: () => openFromCatalogue(page, `${WELCOME}empty/`),
    held: heldRead(held, "welcome/empty"),
    heading: EMPTY_HEADING,
  }),
};

for (const held of ["stylesheet", "document"] as const) {
  for (const [name, setUp] of Object.entries(CASES))
    test(`${name}: while the new page's ${held} waits, the frame paints the old page, and then the new page with no blank picture`, async ({
      page,
    }) => {
      await openWelcome(page, "Browse");
      const frame = page.locator(canvasFrame("desktop"));
      await settled(page, frame, WELCOME_HEADING);
      await expectPaintedSwitch(page, frame, await setUp(page, frame, held));
    });

  test(`the compact layout: while the new page's ${held} waits, the picked frame paints the old page, and then the new page with no blank picture`, async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_WINDOW);
    await page.goto(WELCOME);
    const frame = page.locator(canvasFrame("mobile"));
    await expect(frame).toBeVisible();
    await settled(page, frame, WELCOME_HEADING);
    await expectPaintedSwitch(page, frame, {
      act: () => pressInFrame(frame, "Open the details screen"),
      held: heldRead(held, "details", "mobile"),
      heading: "Details",
    });
  });
}
