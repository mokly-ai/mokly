/**
 * The embedded top bar in a desktop window without a title bar: the bar moves
 * the window from each part that takes no click, and each control takes its
 * presses. Chromium computes `-webkit-app-region` and a browser ignores it, so
 * the checks read the property that the desktop window reads.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

async function startBar(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(() =>
    window.viewerHarness.start("one", {
      responsive: true,
      topBarCenter: true,
      topBarSlots: true,
    }),
  );
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
}

/**
 * The region at one point of the page: that of the topmost element there, or
 * of its nearest ancestor that sets one, as the desktop window's Chromium
 * passes a region down to each element that sets none.
 */
function regionAt(page: Page, x: number, y: number): Promise<string> {
  return page.evaluate(
    ([pointX, pointY]) => {
      for (
        let node = document.elementFromPoint(pointX, pointY);
        node;
        node = node.parentElement
      ) {
        const value =
          getComputedStyle(node).getPropertyValue("-webkit-app-region");
        if (value === "drag" || value === "no-drag") return value;
      }
      return "none";
    },
    [x, y] as const,
  );
}

test("the embedded bar moves a desktop window from each part that takes no click", async ({
  page,
}) => {
  await startBar(page, 1440);
  const viewer = page.locator("#one");
  const bar = viewer.locator(".mbk-topbar");
  const centre = viewer.locator('[data-mokly-slot="topBarCenter"]');
  const end = viewer.locator('[data-mokly-slot="topBarEnd"]');
  await expect(bar).toHaveCSS("-webkit-app-region", "drag");
  for (const [label, control] of [
    ["the mark", viewer.getByRole("link", { name: "Mokly", exact: true })],
    ["the host's centre slot", centre],
    ["the host's end slot", end],
  ] as const) {
    await expect(control, `${label} takes clicks`).toHaveCSS(
      "-webkit-app-region",
      "no-drag",
    );
  }

  // The package leaves the host's own content to the host: a host rule that
  // gives the host's button the drag keeps it.
  await page.addStyleTag({
    content:
      '[data-mokly-slot="topBarCenter"] button { -webkit-app-region: drag; }',
  });
  await expect(
    centre.getByRole("button", { name: "Centre" }),
    "the host's button keeps the region that the host gives it",
  ).toHaveCSS("-webkit-app-region", "drag");

  // The free room between the centre slot and the end slot is the bar's own.
  const [box, room, last] = await Promise.all([
    bar.boundingBox(),
    centre.boundingBox(),
    end.boundingBox(),
  ]);
  if (box === null || room === null || last === null)
    throw new Error("the bar's parts are not drawn");
  const gap = last.x - (room.x + room.width);
  expect(gap, "the room after the centre slot").toBeGreaterThan(16);
  const middle = box.y + box.height / 2;
  expect(await regionAt(page, room.x + room.width + gap / 2, middle)).toBe(
    "drag",
  );
  // The padding before the mark, where a window draws its buttons.
  expect(await regionAt(page, box.x + 4, middle)).toBe("drag");

  // The focused skip link shows over the bar, so the bar takes its presses.
  const mark = viewer.getByRole("link", { name: "Mokly", exact: true });
  await mark.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(
    viewer.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await expect(bar).toHaveCSS("-webkit-app-region", "no-drag");
  await page.keyboard.press("Tab");
  await expect(bar).toHaveCSS("-webkit-app-region", "drag");
});

test("the compact embedded bar moves a desktop window from its padding, and its host button takes clicks", async ({
  page,
}) => {
  await startBar(page, 390);
  const viewer = page.locator("#one");
  const box = await viewer.locator(".mbk-topbar").boundingBox();
  const button = await viewer
    .getByRole("button", { name: "Host end" })
    .boundingBox();
  if (box === null || button === null)
    throw new Error("the bar's parts are not drawn");
  const middle = box.y + box.height / 2;
  expect(await regionAt(page, box.x + 4, middle), "the padding").toBe("drag");
  expect(
    await regionAt(
      page,
      button.x + button.width / 2,
      button.y + button.height / 2,
    ),
    "Host end takes clicks",
  ).toBe("no-drag");
});
