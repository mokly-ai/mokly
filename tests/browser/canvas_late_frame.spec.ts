/**
 * Late frames on the example Serve host, under the late frame rule of the
 * canvas frames contract: a frame whose page is not ready one second after
 * its load starts shows a `Loading…` note. It dims the earlier page that it
 * still shows, also while it is active, and with no earlier page it shows
 * the note alone, with no veil, also while another frame is active. The
 * page's clock runs the second, so no test waits for it.
 */

import { expect, type Locator, type Page, type Route } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  canvasFrame,
  chooseScheme,
  DOCUMENT_FRAME,
} from "./workspace_actions.js";

const GENERATED = "**/static/mokly-generated/example";

/** Install the page's clock, paused, so only `fastForward` moves its timers. */
async function installPausedClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
}

/** Hold each read of `pattern` until the test lets it through. */
async function hold(page: Page, pattern: string): Promise<Route[]> {
  const held: Route[] = [];
  await page.route(pattern, (route) => {
    held.push(route);
  });
  return held;
}

/** The canvas frame that holds the `<iframe>` of `frame`. */
function figure(page: Page, frame: string): Locator {
  return page
    .locator("[data-mokly-stage] figure")
    .filter({ has: page.locator(frame) });
}

/** The computed opacity of a frame's veil: `"1"` dims, `"0"` is clear. */
function veil(frame: Locator): Promise<string> {
  return frame
    .locator(".mbk-canvas-frame-veil")
    .evaluate((element) => getComputedStyle(element).opacity);
}

function stageStatus(page: Page): Locator {
  return page.locator("[data-mokly-stage] [role=status].mbk-canvas-status");
}

test("a frame with no page is late after one second with the note alone and no veil, also while another frame is active", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await installPausedClock(page);
  const held = await hold(
    page,
    `${GENERATED}/screens/welcome/index.desktop.html`,
  );
  await page.goto("/view/example/screens/welcome/");
  const late = figure(page, canvasFrame("desktop"));
  const ready = page.locator(canvasFrame("mobile"));
  await expect(ready).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect.poll(() => held.length).toBe(1);
  await page.clock.fastForward(999);
  await expect(late).not.toHaveAttribute("data-late");
  await expect(stageStatus(page)).toHaveText("");

  await page.clock.fastForward(1);
  await expect(late).toHaveAttribute("data-late", "empty");
  await expect(late.getByText("Loading…", { exact: true })).toBeVisible();
  await expect(stageStatus(page)).toHaveText("Loading preview…");
  // A press in the ready frame makes it active, so the other frames dim,
  // but the late frame has no page to dim.
  await ready.click();
  await expect
    .poll(() => veil(figure(page, canvasFrame("desktop", "dark"))))
    .toBe("1");
  expect(await veil(late)).toBe("0");

  await held[0]!.continue();
  await expect(late).not.toHaveAttribute("data-late");
  await expect(late.getByText("Loading…", { exact: true })).toHaveCount(0);
  await expect(stageStatus(page)).toHaveText("");
  await expect.poll(() => veil(late)).toBe("1");
});

test("an active frame that loads again in place is late over its earlier page, under the veil", async ({
  page,
}) => {
  await installPausedClock(page);
  const held = await hold(page, `${GENERATED}/workspace-guide/index.dark.html`);
  await page.goto("/view/example/workspace-guide/");
  const reading = page.locator(DOCUMENT_FRAME);
  const frame = page.locator("[data-mokly-stage] figure");
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  // The fixed document's one frame is active, so it stays clear.
  expect(await veil(frame)).toBe("0");
  await chooseScheme(page, "dark");
  await expect.poll(() => held.length).toBe(1);
  await page.clock.fastForward(999);
  await expect(frame).not.toHaveAttribute("data-late");

  await page.clock.fastForward(1);
  await expect(frame).toHaveAttribute("data-late", "kept");
  await expect(frame.getByText("Loading…", { exact: true })).toBeVisible();
  await expect.poll(() => veil(frame)).toBe("1");

  await held[0]!.continue();
  await expect(frame).not.toHaveAttribute("data-late");
  await expect.poll(() => veil(frame)).toBe("0");
});
