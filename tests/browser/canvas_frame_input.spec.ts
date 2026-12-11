import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { tabTo } from "./tab_to.js";

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!;
}

/** The canvas places the section on whole pixels, so lengths agree to 1px. */
function near(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1.5);
}

/** The Welcome screen's Desktop · Light frame on the canvas. */
function desktopFrame(page: Page): Locator {
  return page.locator(
    'iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="light"]',
  );
}

/** The zoom that the desktop frame shows: its width on screen over 1280. */
async function zoom(page: Page): Promise<number> {
  return (await box(desktopFrame(page))).width / 1280;
}

test("⌘ or Ctrl with the wheel over a frame zooms the canvas about the pointer, and the keys work while focus is inside a frame", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  const frame = desktopFrame(page);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const pill = page.getByRole("group", { name: "Zoom" });
  const fitted = await zoom(page);
  const before = await box(frame);
  const pointer = {
    x: before.x + before.width * 0.3,
    y: before.y + before.height * 0.6,
  };
  // The frame's document forwards the wheel, which never reaches the canvas
  // itself, and keeps the page's own zoom.
  await page.mouse.move(pointer.x, pointer.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(() => zoom(page)).toBeCloseTo(fitted * Math.exp(0.8), 2);
  // The frame's point under the pointer stays under it.
  const after = await box(frame);
  const factor = after.width / before.width;
  near(pointer.x - after.x, (pointer.x - before.x) * factor);
  near(pointer.y - after.y, (pointer.y - before.y) * factor);

  // Focus moves into the frame's document, which forwards the canvas keys
  // from each element that does not take text: its Workspace name field
  // comes first, and the link after it.
  await tabTo(
    page,
    page.locator("[data-mokly-stage]").getByRole("button", {
      name: "Copy path example/screens/welcome",
      exact: true,
    }),
  );
  await page.keyboard.press("Tab");
  const focused = frame.contentFrame().locator(":focus");
  await expect(focused).toHaveAttribute("aria-label", "Workspace name");
  await page.keyboard.press("Equal");
  await page.keyboard.press("Tab");
  await expect(focused).toHaveJSProperty("localName", "a");
  await expect(frame).toBeFocused();
  // The field kept its key: the zoom has not changed.
  expect(await zoom(page)).toBeCloseTo(fitted * Math.exp(0.8), 2);
  const zoomed = await zoom(page);
  await page.keyboard.press("Equal");
  await expect.poll(() => zoom(page)).toBeCloseTo(zoomed * 1.25, 2);
  await page.keyboard.press("Minus");
  await expect.poll(() => zoom(page)).toBeCloseTo(zoomed, 2);
  await page.keyboard.press("Shift+Digit0");
  await expect(pill).toContainText("100%");
  await page.keyboard.press("Shift+Digit1");
  await expect.poll(() => zoom(page)).toBeCloseTo(fitted, 2);
  await expect(frame).toBeFocused();
});

/** Hold Ctrl and turn the wheel 100px up at a point of the page. */
async function zoomWheel(page: Page, point: { x: number; y: number }) {
  await page.mouse.move(point.x, point.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
}

test("⌘ or Ctrl with the wheel over a panel zooms the canvas about the stage's centre, not the page", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  const frame = desktopFrame(page);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const fitted = await zoom(page);
  const stage = await box(page.locator(".mbk-canvas-stage"));
  const panel = await box(page.getByRole("navigation", { name: "Catalogue" }));
  // The panel lies outside the canvas's own gestures, so without the shell
  // the browser would zoom the whole page for this wheel.
  await page.evaluate(() => {
    const seen = window as { pageZoomKept?: boolean };
    seen.pageZoomKept = true;
    window.addEventListener("wheel", (event) => {
      if (!event.defaultPrevented) seen.pageZoomKept = false;
    });
  });
  await zoomWheel(page, {
    x: panel.x + panel.width / 2,
    y: panel.y + panel.height / 2,
  });
  await expect.poll(() => zoom(page)).toBeCloseTo(fitted * Math.exp(0.8), 2);
  expect(
    await page.evaluate(
      () => (window as { pageZoomKept?: boolean }).pageZoomKept,
    ),
  ).toBe(true);
  const overPanel = await box(frame);

  // The same wheel over the canvas at the stage's centre places the frame
  // in the same place.
  await page.keyboard.press("Shift+Digit1");
  await expect.poll(() => zoom(page)).toBeCloseTo(fitted, 2);
  await zoomWheel(page, {
    x: stage.x + stage.width / 2,
    y: stage.y + stage.height / 2,
  });
  await expect.poll(() => zoom(page)).toBeCloseTo(fitted * Math.exp(0.8), 2);
  const overCanvas = await box(frame);
  near(overPanel.x, overCanvas.x);
  near(overPanel.y, overCanvas.y);
});

test("a pinch or ⌘ or Ctrl with the wheel over a frame that still loads zooms the canvas, not the page, and the page takes input once it loads", async ({
  page,
}) => {
  // Each frame's document waits, so its mount stays loading. A frame's page
  // forwards no input before its mount is ready.
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.isNavigationRequest() && request.frame() !== page.mainFrame())
      await released;
    await route.continue();
  });
  try {
    await page.goto("/view/example/screens/welcome/");
    const frame = desktopFrame(page);
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");
    const fitted = await zoom(page);
    const area = await box(frame);
    const centre = {
      x: area.x + area.width / 2,
      y: area.y + area.height / 2,
    };
    await zoomWheel(page, centre);
    await expect.poll(() => zoom(page)).toBeCloseTo(fitted * Math.exp(0.8), 2);
    // A trackpad pinch, which the browser would turn into the page's zoom.
    const wheeled = await zoom(page);
    const client = await page.context().newCDPSession(page);
    await client.send("Input.synthesizePinchGesture", {
      ...centre,
      scaleFactor: 2,
      gestureSourceType: "mouse",
    });
    await expect.poll(() => zoom(page)).toBeGreaterThan(wheeled);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    release();
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    // Fit brings the page's field back into the stage.
    await page.keyboard.press("Shift+Digit1");
    await expect.poll(() => zoom(page)).toBeCloseTo(fitted, 2);
    const field = frame
      .contentFrame()
      .getByRole("textbox", { name: "Workspace name" });
    await field.click();
    await expect(field).toBeFocused();
  } finally {
    release();
  }
});
