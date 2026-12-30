/**
 * The cover of a standby on the copied static example catalogue. The old
 * page never paints, so no picture lies over the frame at the switch. While
 * the deployment check holds the switch, the standby's page has loaded and
 * painted behind the frame, but the frame shows only its opaque surface.
 * Once the check ends, the standby's page shows.
 */

import { expect, type Page } from "@playwright/test";

import { hold, holdLateFrames, letThrough } from "./page_clock.js";
import { inkIn, nextPaint, type Clip } from "./screen_switch_pixels.js";
import { test } from "./static_test.js";

const WELCOME = "/view/example/screens/welcome/";
const EMPTY = `${WELCOME}empty/`;
const EMPTY_HEADING = "Create your first workspace";
const WELCOME_DESKTOP = "**/example/screens/welcome/index.desktop*.html";
const DEPLOYMENT = "**/mokly-viewer/deployment.json";

/** The count of dark pixels in `clip` of the page, as the page shows now. */
async function inkNow(page: Page, clip: Clip): Promise<number> {
  await nextPaint(page);
  const shot = await page.screenshot();
  const [ink] = await inkIn(page, [shot.toString("base64")], clip);
  return ink!;
}

test("a held switch whose old page never painted shows the frame's surface, not the standby, until the check ends", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await hold(page, WELCOME_DESKTOP);
  await page.goto(WELCOME);
  await holdLateFrames(page);
  const link = page.locator(`a[href="${EMPTY}"]`).first();
  await link.hover();
  const standby = page.locator(
    '[data-mokly-stage] figure[data-canvas-frame="desktop"][data-preview-color-scheme="light"] .mbk-frag-standby',
  );
  await expect(standby.contentFrame().locator("h1").first()).toHaveText(
    EMPTY_HEADING,
  );
  const box = await standby.boundingBox();
  if (!box) throw new Error("No standby box");
  // The part of the frame inside the window, inside its edge.
  const x = Math.max(0, Math.round(box.x)) + 2;
  const y = Math.max(0, Math.round(box.y)) + 2;
  const clip = {
    x,
    y,
    width: Math.min(1440, Math.round(box.x + box.width)) - x - 2,
    height: Math.min(900, Math.round(box.y + box.height)) - y - 2,
  };
  const held = await hold(page, DEPLOYMENT);

  await link.click();
  await expect(page).toHaveURL(new RegExp(`${EMPTY}$`));
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await expect(standby).toBeAttached();
  expect(await inkNow(page, clip)).toBeLessThan(40);

  await letThrough(page, DEPLOYMENT, held);
  const frame = page.locator(
    '[data-mokly-stage] iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="light"]',
  );
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(frame.contentFrame().locator("h1").first()).toHaveText(
    EMPTY_HEADING,
  );
  expect(await inkNow(page, clip)).toBeGreaterThan(40);
});
