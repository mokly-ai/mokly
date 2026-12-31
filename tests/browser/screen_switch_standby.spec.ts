/**
 * The standby on the example Serve host. A pointer that rests on a screen's
 * link loads that screen's page behind the live page. The click then shows
 * that page with no new read of it, with no picture of the old page, and
 * with no blank picture between. A pointer that crosses the catalogue's
 * list loads no page. A standby that fails goes from its frame with no
 * message, and the click loads that frame's page as with no standby.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { openWelcome, WELCOME } from "./canvas_selection_actions.js";
import { answerFirst, pauseClock } from "./page_clock.js";
import {
  frameElement,
  PICTURES,
  sameElement,
  watchPictures,
} from "./screen_switch_actions.js";
import {
  frameClip,
  inkIn,
  nextPaint,
  recordPaint,
} from "./screen_switch_pixels.js";
import { canvasFrame } from "./workspace_actions.js";

const DETAILS = "/view/example/screens/details/";
const DETAILS_HEADING = "Example catalogue details";
const DETAILS_PAGE = "/example/screens/details/index.desktop.html";
/** The details page on any origin, with or without a query. */
const DETAILS_ADDRESS =
  /\/example\/screens\/details\/index\.desktop\.html(?:\?.*)?$/u;
const STANDBYS = "[data-mokly-stage] .mbk-frag-standby";

/** The reads of the details screen's desktop page, as the page asks for them. */
function detailsReads(page: Page): string[] {
  const reads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith(DETAILS_PAGE))
      reads.push(request.url());
  });
  return reads;
}

/** The catalogue's link to the screen at `href`. */
const link = (page: Page, href: string) =>
  page.locator(`a[href="${href}"]`).first();

/**
 * Wait until the standby behind `frame` has loaded the details page and
 * the shell has drawn two more frames, so the standby has painted.
 */
async function paintedStandby(page: Page, frame: Locator) {
  const standby = page
    .locator("[data-mokly-stage] figure")
    .filter({ has: frame })
    .locator(".mbk-frag-standby");
  await expect(standby.contentFrame().locator("h1").first()).toHaveText(
    DETAILS_HEADING,
  );
  // The frame's own document answers, also when it runs on another origin.
  await expect
    .poll(() =>
      standby
        .contentFrame()
        .locator("html")
        .evaluate(() => document.readyState === "complete"),
    )
    .toBe(true);
  await nextPaint(page);
  await nextPaint(page);
  return frameElement(standby);
}

test("a pointer that rests on a screen's link loads its page behind the live page, and the click shows that element with no new read, no picture, and no blank picture", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const reads = detailsReads(page);
  await link(page, DETAILS).hover();
  const standby = await paintedStandby(page, frame);
  expect(
    await standby.evaluate(
      (element) =>
        element.getAttribute("aria-hidden") === "true" &&
        element.hasAttribute("inert") &&
        !element.hasAttribute("title") &&
        element.getAttributeNames().every((name) => !name.startsWith("data-")),
    ),
  ).toBe(true);
  await expect(page).toHaveURL(new RegExp(`${WELCOME}$`));
  const count = reads.length;
  expect(count).toBeGreaterThan(0);

  const clip = await frameClip(frame);
  const pictured = await watchPictures(page);
  const pictures = await recordPaint(page, async () => {
    await link(page, DETAILS).click();
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    await expect(frame.contentFrame().locator("h1").first()).toHaveText(
      DETAILS_HEADING,
    );
    await nextPaint(page);
  });
  expect(await sameElement(frame, standby)).toBe(true);
  expect(reads.length).toBe(count);
  expect(await pictured()).toBe(false);
  await expect(page.locator(STANDBYS)).toHaveCount(0);
  const ink = (await inkIn(page, pictures, clip)).filter(
    (value) => !Number.isNaN(value),
  );
  expect(ink.length).toBeGreaterThan(0);
  expect(ink.filter((value) => value < 40)).toEqual([]);
});

test("a pointer that crosses the catalogue's list loads no page, and a rest on one link loads that page", async ({
  page,
}) => {
  await pauseClock(page);
  await openWelcome(page, "Browse");
  const reads = detailsReads(page);
  const rows = page
    .locator('[data-nav-row][data-entry-kind="screen"]')
    .filter({ visible: true });
  await expect(rows.first()).toBeVisible();
  const first = await rows.first().boundingBox();
  const last = await rows.last().boundingBox();
  if (!first || !last) throw new Error("No catalogue rows");
  const x = first.x + first.width / 2;
  await page.mouse.move(x, first.y + 2);
  await page.mouse.move(x, last.y + last.height - 2, { steps: 20 });
  const stage = await page.locator("[data-mokly-stage]").boundingBox();
  if (!stage) throw new Error("No stage");
  await page.mouse.move(stage.x + 4, stage.y + 4);
  await page.clock.runFor(1_000);
  await expect(page.locator(STANDBYS)).toHaveCount(0);
  expect(reads).toEqual([]);

  await link(page, DETAILS).hover();
  await page.clock.runFor(100);
  await expect(page.locator(STANDBYS).first()).toBeAttached();
  await expect.poll(() => reads.length).toBeGreaterThan(0);
});

test("a standby whose page fails goes with no message, and the click loads the page as with no standby", async ({
  page,
}) => {
  // A live page of Serve carries `mokly-host` in its query.
  await answerFirst(page, DETAILS_ADDRESS, (route) => route.abort("failed"));
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const reads = detailsReads(page);
  await link(page, DETAILS).hover();
  await expect.poll(() => reads.length).toBeGreaterThan(0);
  // The failure ends the standby of its own frame only.
  await expect(
    page
      .locator("[data-mokly-stage] figure")
      .filter({ has: frame })
      .locator(".mbk-frag-standby"),
  ).toHaveCount(0);
  await expect(page.locator(STANDBYS)).toHaveCount(3);
  const failed = reads.length;
  await expect(frame.contentFrame().locator("h1").first()).not.toHaveText(
    DETAILS_HEADING,
  );

  await link(page, DETAILS).click();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(frame.contentFrame().locator("h1").first()).toHaveText(
    DETAILS_HEADING,
  );
  await expect(page.locator(PICTURES)).toHaveCount(0);
  expect(reads.length).toBeGreaterThan(failed);
});
