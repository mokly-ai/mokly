/**
 * The selection box behind a custom frame adapter that settles a measurement
 * late, under the replacement rule of the frame adapter contract: the box of
 * the next selection shows while the box of the replaced frame still waits.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  drawnSelection,
  expectElementDetails,
} from "./canvas_selection_actions.js";
import type {} from "./viewer_harness.js";
import { canvasFrame, expectFrameTakesInput } from "./workspace_actions.js";

declare global {
  interface Window {
    /** The measurements that the custom adapter holds, by their method. */
    lateBoxes: { method: string; settle(): void }[];
  }
}

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture({
    extra:
      'export const other = defineScreen({...metadata, path: "other", title: "Other", props: {}, render: () => <main><h1>Other</h1><action.Component label="Visible" /></main>});',
  });
});
test.afterAll(async () => fixture?.close());

/**
 * Open Home with an adapter that holds each answer of `method` of Home's
 * frames until the test settles it, also after the frame is replaced.
 */
async function openWithLateBoxes(
  page: Page,
  method: "boxModel" | "elementBoxModel",
): Promise<void> {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate((method) => {
    window.lateBoxes = [];
    const host = window.viewerHarness.start("one");
    const adapter = host.props.frameAdapter!;
    host.props.frameAdapter = {
      async mount(frame, view) {
        const mounted = await adapter.mount(frame, view);
        const measure = mounted[method]!.bind(mounted) as (
          target: never,
        ) => Promise<never>;
        if (view.url.pathname.includes("/home/"))
          mounted[method] = async (target: never) => {
            const answer = await measure(target);
            await new Promise<void>((settle) =>
              window.lateBoxes.push({ method, settle }),
            );
            return answer;
          };
        return mounted;
      },
    };
    host.render();
  }, method);
  await page
    .locator("#one")
    .getByRole("tab", { name: "Inspect", exact: true })
    .click();
}

/** The Action of the shown screen's Mobile · Light frame. */
const action = (page: Page) =>
  page
    .frameLocator(`#one ${canvasFrame("mobile")}`)
    .getByRole("button", { name: "Visible" });

for (const [method, name] of [
  ["boxModel", "Action"],
  ["elementBoxModel", "button"],
] as const)
  test(`the next frame's selection shows its box while a replaced frame still holds its ${method}`, async ({
    page,
  }) => {
    await openWithLateBoxes(page, method);
    const viewer = page.locator("#one");
    const select = async () => {
      await expectFrameTakesInput(
        page.locator(`#one ${canvasFrame("mobile")}`),
      );
      await action(page).click();
      if (method === "boxModel") return;
      await expect(drawnSelection(viewer, "Action")).toBeVisible();
      await expectElementDetails(viewer);
      await action(page).click();
    };
    await select();
    await expect
      .poll(() => page.evaluate(() => window.lateBoxes.length))
      .toBe(1);
    await expect(drawnSelection(viewer, name)).toHaveCount(0);

    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .ref.current.select({ screenPath: "other" }),
    );
    await expect(
      page
        .frameLocator(`#one ${canvasFrame("mobile")}`)
        .getByRole("heading", { name: "Other" }),
    ).toBeVisible();
    await select();
    await expect(drawnSelection(viewer, name)).toBeVisible();
    expect(await page.evaluate(() => window.lateBoxes.length)).toBe(1);

    await page.evaluate(() => window.lateBoxes[0]!.settle());
    await expect(drawnSelection(viewer, name)).toBeVisible();
  });
