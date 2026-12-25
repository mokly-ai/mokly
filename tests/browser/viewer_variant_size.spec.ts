/**
 * The size of a component variant that a reader opens from the phone's panel
 * sheet, in an embedded viewer whose frames are cross-origin. Such a frame
 * answers its measurement over messages, so the case holds that answer: the
 * frame stays out of sight until its size is known. The canvas then shows it
 * at the zoom that fits that size, and pans it above the sheet.
 */

import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { variantRow } from "./panel_parts.js";
import { expectOwnTopAtBar } from "./sheet_pan_actions.js";
import { followupFixture } from "./viewer_followup_fixture.js";
import type {} from "./viewer_harness.js";
import { openPanelSheet } from "./workspace_actions.js";

interface HeldSizes extends Window {
  /** Hold each measurement's answer from now on. */
  holdSizes(): void;
  /** Answer each held measurement and hold no more. */
  releaseSizes(): void;
  heldSizes: number;
}

let fixture: Awaited<ReturnType<typeof followupFixture>>;
test.beforeAll(async () => {
  fixture = await followupFixture();
});
test.afterAll(async () => fixture?.close());

test.use({ viewport: { width: 390, height: 844 } });

test("a variant opened from the phone's sheet stays out of sight until its size is known, then shows at full size with its label at the entry bar", async ({
  page,
}) => {
  // A user cannot delay the answer, so the page holds the message, in a
  // listener that hears it before the viewer does.
  await page.addInitScript(() => {
    const state = window as unknown as HeldSizes;
    const held: MessageEvent[] = [];
    let holding = false;
    state.heldSizes = 0;
    window.addEventListener(
      "message",
      (event) => {
        if (!holding || !String(event.data).includes('"content-box"')) return;
        event.stopImmediatePropagation();
        held.push(event);
        state.heldSizes = held.length;
      },
      true,
    );
    state.holdSizes = () => {
      holding = true;
    };
    state.releaseSizes = () => {
      holding = false;
      for (const { data, origin, source } of held)
        window.dispatchEvent(
          new MessageEvent("message", { data, origin, source }),
        );
    };
  });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(() =>
    window.viewerHarness.start("one", {
      cross: true,
      responsive: true,
      defaultSelection: { screenPath: "action/default", viewport: "desktop" },
    }),
  );
  const cell = page.locator("#one .mbk-canvas-cell:not([hidden])");
  await expect(cell.locator("iframe")).not.toHaveJSProperty(
    "offsetWidth",
    1280,
  );
  await expect(
    page.locator('#one iframe[data-mokly-frame-state="loading"]'),
  ).toHaveCount(0);
  // On a viewer this short, the frame does not fit above the sheet, so the
  // canvas pans it once its size is known.
  await page.locator("#one").evaluate((viewer) => {
    viewer.style.height = "340px";
  });
  await page.evaluate(() => (window as unknown as HeldSizes).holdSizes());
  await openPanelSheet(page);
  await variantRow(page, "Disabled").click();
  await page.waitForFunction(
    () => (window as unknown as HeldSizes).heldSizes === 1,
  );
  const picked = cell.locator(
    'iframe[data-workspace-variant="action/disabled"]',
  );
  await expect(picked).toHaveCount(1);
  await expect(picked).toBeHidden();
  await page.evaluate(() => (window as unknown as HeldSizes).releaseSizes());
  await expect(picked).toBeVisible();
  await expect
    .poll(() =>
      picked.evaluate((frame: HTMLIFrameElement) => ({
        desktop: frame.offsetWidth === 1280,
        zoom: frame.getBoundingClientRect().width / frame.offsetWidth,
      })),
    )
    .toEqual({ desktop: false, zoom: 1 });
  await expectOwnTopAtBar(page);
});
