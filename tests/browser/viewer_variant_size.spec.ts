/**
 * The size of a component variant that a reader opens from the phone's panel
 * sheet, in an embedded viewer whose frames are cross-origin. Such a frame
 * answers its measurement over messages, so each case holds that answer: the
 * frame stays out of sight until its size is known. The canvas then shows it
 * at the zoom that fits that size, pans it above the sheet, and draws its
 * highlight, also when its size stays the same.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import type { Box } from "@mokly/frame";

import { test } from "./browser_test.js";
import {
  closeOpenSheet,
  openPanelTab,
  revealInPanel,
} from "./panel_actions.js";
import { variantRow } from "./panel_parts.js";
import { expectOwnTopAtBar } from "./sheet_pan_actions.js";
import { followupFixture } from "./viewer_followup_fixture.js";
import type {} from "./viewer_harness.js";
import { openPanelSheet } from "./workspace_actions.js";

interface HeldSizes extends Window {
  /** Hold each measurement's answer from now on. */
  holdSizes(): void;
  /**
   * Answer each held measurement and hold no more. Each answer gives `box`,
   * if given, in place of its own.
   */
  releaseSizes(box?: Box): void;
  heldSizes: number;
}

let fixture: Awaited<ReturnType<typeof followupFixture>>;
test.beforeAll(async () => {
  fixture = await followupFixture();
});
test.afterAll(async () => fixture?.close());

test.use({ viewport: { width: 390, height: 844 } });

/** The cell of the one frame that the compact canvas shows. */
const shownCell = (page: Page): Locator =>
  page.locator("#one .mbk-canvas-cell:not([hidden])");

/**
 * Open a component's variant in a cross-origin viewer whose measurements'
 * answers the page can hold, once every frame of its set has loaded.
 */
async function openVariantViewer(page: Page, screenPath: string) {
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
    state.releaseSizes = (box) => {
      holding = false;
      for (const { data, origin, source } of held)
        window.dispatchEvent(
          new MessageEvent("message", {
            data: box
              ? JSON.stringify({ ...JSON.parse(data), contentBox: box })
              : data,
            origin,
            source,
          }),
        );
    };
  });
  await page.clock.install();
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    (screenPath) =>
      window.viewerHarness.start("one", {
        cross: true,
        responsive: true,
        defaultSelection: { screenPath, viewport: "desktop" },
      }),
    screenPath,
  );
  await expect(shownCell(page).locator("iframe")).not.toHaveJSProperty(
    "offsetHeight",
    800,
  );
  await expect(
    page.locator('#one iframe[data-mokly-frame-state="loading"]'),
  ).toHaveCount(0);
}

/**
 * Open a variant from the panel sheet while its measurement's answer is held,
 * and return its frame, which stays out of sight. The clock stands still until
 * the answer, so the wait for the size cannot end on a slow machine.
 */
async function openHeldVariant(
  page: Page,
  title: string,
  variantPath: string,
): Promise<Locator> {
  await page.evaluate(() => (window as unknown as HeldSizes).holdSizes());
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000));
  await variantRow(page, title).click();
  await page.waitForFunction(
    () => (window as unknown as HeldSizes).heldSizes === 1,
  );
  const picked = shownCell(page).locator(
    `iframe[data-workspace-variant="${variantPath}"]`,
  );
  await expect(picked).toHaveCount(1);
  await expect(picked).toBeHidden();
  return picked;
}

test("a variant opened from the phone's sheet stays out of sight until its size is known, then shows at full size with its label at the entry bar", async ({
  page,
}) => {
  await openVariantViewer(page, "action/default");
  // On a viewer this short, the frame does not fit above the sheet, so the
  // canvas pans it once its size is known.
  await page.locator("#one").evaluate((viewer) => {
    viewer.style.height = "340px";
  });
  await openPanelSheet(page);
  const picked = await openHeldVariant(page, "Disabled", "action/disabled");
  await page.evaluate(() => (window as unknown as HeldSizes).releaseSizes());
  await page.clock.resume();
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

test("a variant whose size stays the same shows with its highlight once its size is known", async ({
  page,
}) => {
  await openVariantViewer(page, "pane/default");
  await openPanelTab(page, "Browse");
  const picked = await openHeldVariant(page, "Second", "pane/second");
  // The highlight measures its boxes while the frame is out of sight.
  const highlight = page.getByRole("switch", {
    name: "Highlight components",
    exact: true,
  });
  await revealInPanel(page, highlight);
  await highlight.click();
  const mask = page.locator("#one .mbk-highlight-layer");
  // It reads the frame between animation frames, so the clock moves in steps
  // that stay far below the limit of the wait.
  await expect
    .poll(async () => {
      await page.clock.runFor(20);
      return mask.count();
    })
    .toBe(1);
  await expect(mask).toBeHidden();
  // An open sheet pans the canvas once the frame shows, and a closing sheet
  // moves it. Both draw the highlight again, so the sheet closes first, and
  // the clock runs until the canvas and the highlight have no work left.
  await closeOpenSheet(page);
  for (let step = 0; step < 20; step += 1) {
    await page.clock.runFor(50);
    await picked.evaluate((frame) => frame.isConnected);
  }
  await expect(mask).toBeHidden();
  // The frame waits at the desktop size, so this answer changes no size.
  await page.evaluate(() =>
    (window as unknown as HeldSizes).releaseSizes({
      x: 0,
      y: 0,
      width: 1280,
      height: 800,
    }),
  );
  await page.clock.resume();
  await expect(picked).toBeVisible();
  await expect(picked).toHaveJSProperty("offsetWidth", 1280);
  await expect(mask).toBeVisible();
});
