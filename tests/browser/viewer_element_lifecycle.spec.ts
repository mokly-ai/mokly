import { expect, type Locator, type Page } from "@playwright/test";

import type { ElementRef } from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { untilFrameLoads } from "./frame_load.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: '<action.Component label="Visible" /><MockLink to="action">Open Action</MockLink>',
  });
});
test.afterAll(async () => fixture?.close());

/**
 * The home screen's `main` in its Mobile Light view: the only child of
 * `body`, outside every region, with no own text.
 */
function mobileElement(): ElementRef {
  return {
    screenPath: "home",
    viewport: "mobile",
    colorScheme: "light",
    owner: null,
    path: [0],
    tag: "main",
    id: null,
    className: null,
    text: 2166136261,
    position: { x: 0, y: 0 },
  };
}

async function openViewer(page: Page): Promise<Locator> {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(() =>
    window.viewerHarness.start("one", {
      defaultSelection: { screenPath: "home", viewport: "mobile" },
    }),
  );
  const frame = page.locator(
    'iframe[data-workspace-frame="mobile"][data-workspace-color-scheme="light"]',
  );
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  return frame;
}

async function loadUnowned(frame: Locator): Promise<void> {
  await untilFrameLoads(frame, () =>
    frame.evaluate((iframe: HTMLIFrameElement) =>
      iframe.contentWindow!.location.assign("/static/unowned.html"),
    ),
  );
}

async function goBack(frame: Locator): Promise<void> {
  await untilFrameLoads(frame, () =>
    frame.evaluate((iframe: HTMLIFrameElement) =>
      iframe.contentWindow!.history.back(),
    ),
  );
}

test("a later load clears an element marker and highlight, then Back remounts the element state", async ({
  page,
}) => {
  const frame = await openViewer(page);
  const element = mobileElement();
  await page.evaluate((element) => {
    window.viewerHarness.get("one").setMarkers([{ id: "element", element }]);
  }, element);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === "markers")?.value,
      ),
    )
    .toEqual([{ id: "element", status: "visible", match: "exact" }]);
  await awaitViewerWork(
    page,
    (element) =>
      window.holdViewerWork(
        window.viewerHarness
          .get("one")
          .ref.current.highlightElements([element]),
      ),
    element,
  );
  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(1);

  await loadUnowned(frame);
  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
  await expect(page.locator("[data-mokly-label-layer] button")).toHaveCount(0);
  await expect(page.locator("[data-mokly-marker]")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === "markers")?.value,
      ),
    )
    .toEqual([{ id: "element", status: "unavailable" }]);

  await goBack(frame);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === "markers")?.value,
      ),
    )
    .toEqual([{ id: "element", status: "visible", match: "exact" }]);
});

test("a later load ends an active element pick once with navigation", async ({
  page,
}) => {
  const frame = await openViewer(page);
  await awaitViewerWork(page, () =>
    window.holdViewerWork(
      window.viewerHarness.get("one").ref.current.startPick("element"),
    ),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.filter((event) => event.name === "pick-start").length,
      ),
    )
    .toBe(1);

  await loadUnowned(frame);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.filter((event) => event.name === "pick-end"),
      ),
    )
    .toEqual([{ name: "pick-end", value: { reason: "navigation" } }]);
  await frame
    .contentFrame()
    .getByRole("link", { name: "Unowned action" })
    .click();
  await expect(frame.contentFrame().getByText("No probe")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.filter((event) => event.name === "pick-end").length,
      ),
    )
    .toBe(1);
});
