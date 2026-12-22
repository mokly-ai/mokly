import { expect } from "@playwright/test";

import type { MoklyViewerProps } from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

test.beforeEach(async ({ page }) => {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
});

test("StrictMode replay retains one disposable resize controller", async ({
  page,
}) => {
  await page.evaluate(() =>
    window.viewerHarness.start("one", { strict: true }),
  );
  const handle = page.getByRole("separator", {
    name: "Resize navigation panel",
  });
  const before = Number(await handle.getAttribute("aria-valuenow"));
  await handle.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 16));
  const after = await page.evaluate(() => {
    const handle = document.querySelector<HTMLElement>(
      "[data-mokly-nav-resize]",
    )!;
    window.viewerHarness.remove("one");
    handle.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    return Number(handle.getAttribute("aria-valuenow"));
  });
  expect(after).toBe(before + 16);
});

test("callback exceptions preserve identity and are not viewer failures", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one"));
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  const callbackError = await page.evaluateHandle(() => {
    const host = window.viewerHarness.get("one");
    const error = new Error("Host callback failed");
    host.props.onPickStart = () => {
      throw error;
    };
    host.props.slots = { topBarStart: "Callbacks installed" };
    host.render();
    return error;
  });
  try {
    await page.waitForFunction(
      () =>
        document.querySelector('[data-mokly-slot="topBarStart"]')
          ?.textContent === "Callbacks installed",
      undefined,
      { timeout: 15_000 },
    );
    const result = await awaitViewerWork(
      page,
      (error: Error) =>
        window.holdViewerWork(
          (async () => {
            const host = window.viewerHarness.get("one");
            try {
              await host.ref.current.startPick();
            } catch (caught) {
              host.ref.current.cancelPick();
              return {
                same: caught === error,
                errors: host.events.filter((event) => event.name === "error"),
              };
            }
            return null;
          })(),
        ),
      callbackError,
    );
    expect(result).toEqual({ same: true, errors: [] });
  } finally {
    await callbackError.dispose();
  }
});

test("slot changes keep selection and overlay excludes shell controls", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one", { slots: true }));
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  const result = await page.evaluate(async () => {
    const host = window.viewerHarness.get("one");
    host.ref.current.select({ screenPath: null });
    host.props.slots = { ...host.props.slots, emptyState: "Updated host home" };
    host.render();
    await new Promise(requestAnimationFrame);
    return document.querySelector<HTMLElement>(
      '[data-mokly-slot="emptyState"]',
    )!.hidden;
  });
  expect(result).toBe(false);
  await expect(page.getByText("Updated host home")).toBeVisible();
  await page.evaluate(() =>
    window.viewerHarness.get("one").ref.current.select({ screenPath: "home" }),
  );
  const overlay = await page
    .locator('[data-mokly-slot="stageOverlay"]')
    .boundingBox();
  const preview = await page.locator("[data-workspace-preview]").boundingBox();
  expect(overlay).toEqual(preview);
});

test("slot-only rerenders retain an active pick", async ({ page }) => {
  await page.evaluate(() => window.viewerHarness.start("one", { slots: true }));
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  await page.evaluate(() =>
    window.viewerHarness.get("one").ref.current.startPick(),
  );
  const labels = page.locator("[data-mokly-label-layer] button");
  await expect.poll(() => labels.count()).toBeGreaterThan(0);
  const labelCount = await labels.count();
  await page.evaluate(async () => {
    const host = window.viewerHarness.get("one");
    host.props.slots = {
      ...host.props.slots,
      topBarStart: "Updated while picking",
    };
    host.render();
    await new Promise(requestAnimationFrame);
    await host.ref.current.startPick();
  });
  await expect(page.getByText("Updated while picking")).toBeVisible();
  await expect(labels).toHaveCount(labelCount);
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "pick-start"),
    ),
  ).toHaveLength(1);
});

test("source and adapter replacement end pick and remount; unmount is silent", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one"));
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  await page.evaluate(async () => {
    const host = window.viewerHarness.get("one");
    await host.ref.current.startPick();
    host.props = {
      ...host.props,
      index: structuredClone(host.props.index),
    } as MoklyViewerProps;
    host.render();
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.filter((event) => event.name === "pick-end")
          .map((event) => event.value),
      ),
    )
    .toEqual([{ reason: "source-change" }]);
  await page.evaluate(async () => {
    const host = window.viewerHarness.get("one");
    await host.ref.current.startPick();
    host.props.frameAdapter = { ...host.props.frameAdapter! };
    host.render();
    await new Promise(requestAnimationFrame);
  });
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "pick-end")
        .map((event) => event.value),
    ),
  ).toEqual([{ reason: "source-change" }, { reason: "source-change" }]);
  await page.evaluate(async () => {
    const host = window.viewerHarness.get("one");
    await host.ref.current.startPick();
    host.events.length = 0;
    window.viewerHarness.remove("one");
  });
  expect(
    await page.evaluate(() => window.viewerHarness.get("one").events),
  ).toEqual([]);
});

test("styles and duplicate ids do not escape independent roots", async ({
  page,
}) => {
  const before = await page.evaluate(() => ({
    margin: getComputedStyle(document.body).margin,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  await page.evaluate(() => {
    window.viewerHarness.start("one");
    window.viewerHarness.start("two");
  });
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("two").ref.current),
  );
  const result = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map(
      (element) => element.id,
    );
    return {
      unique: new Set(ids).size === ids.length,
      margin: getComputedStyle(document.body).margin,
      background: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(result).toEqual({ unique: true, ...before });
});

test("catalogue resizing changes only its mounted viewer root", async ({
  page,
}) => {
  // The right panel holds the inspector without a divider of its own, so the
  // floating catalogue's divider is the root's resize.
  await page.evaluate(() => {
    window.viewerHarness.start("one");
    window.viewerHarness.start("two");
  });
  const first = page.locator("#one [data-mokly-shell]");
  const second = page.locator("#two [data-mokly-shell]");
  await second.evaluate((root) => root.classList.add("mbk-nav-resizing"));
  const divider = first.getByRole("separator", {
    name: "Resize navigation panel",
  });
  const box = await divider.boundingBox();
  if (!box) throw new Error("navigation divider bounds unavailable");

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(first).toHaveClass(/mbk-nav-resizing/);
  await expect(second).toHaveClass(/mbk-nav-resizing/);
  await expect(page.locator("body")).not.toHaveClass(/mbk-nav-resizing/);
  await page.mouse.up();

  await expect(first).not.toHaveClass(/mbk-nav-resizing/);
  await expect(second).toHaveClass(/mbk-nav-resizing/);
});
