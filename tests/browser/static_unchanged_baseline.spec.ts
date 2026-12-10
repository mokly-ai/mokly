/**
 * A copy built with base `HEAD`: Changes compares the current commit with
 * itself, so the publication is ready and lists no change. A screen that
 * changed against the fixture base stays usable as Unmodified, without
 * comparison controls, failed requests, or a live event stream.
 */

import { stat } from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";

import { viewHref } from "../../packages/viewer/src/navigation/routes.js";

import { additionsCopyTest } from "./additions_copy_test.js";
import { comparisonPaths } from "./comparison_test.js";
import {
  awaitRoutedDetail,
  changesPaths,
  comparisonIndex,
  expectNoCompareModes,
} from "./comparison_ui.js";
import { chooseViewport, viewportFrame } from "./workspace_actions.js";

const test = additionsCopyTest("browser-head-baseline", undefined, "HEAD");

test("the owning catalogue stays usable when HEAD is the unchanged baseline", async ({
  additionsCopy,
  page,
  request,
  baseURL,
}, info) => {
  const index = await comparisonIndex(request, baseURL);
  expect(index.changesStatus).toBe("ready");
  expect(index.comparisonUrl).toMatch(/\/generations\/[a-f0-9]{64}\/$/u);
  expect(changesPaths(index)).toEqual([]);
  const generation = new URL(index.comparisonUrl!, baseURL);
  const failures: string[] = [];
  const requests: string[] = [];
  page.on("request", (sent) => requests.push(sent.url()));
  page.on("response", (response) => {
    if (response.status() >= 400) failures.push(response.url());
  });
  const route = `${viewHref(comparisonPaths.changed)}?fragment=end`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route);
  await expect(page).toHaveURL(`${baseURL}${route}`);
  await chooseViewport(page, "desktop");
  await expect(page.locator("[data-workspace-status]")).toHaveText(
    "Unmodified",
  );
  await awaitRoutedDetail(page, comparisonPaths.changed);
  await expectNoCompareModes(page);
  await expect(
    page.locator('button[data-filter="changed"] .mbk-nav-filter-count'),
  ).toHaveText("0");
  // The canvas shows the current frames of the chosen viewport.
  const frames = page
    .locator("iframe[data-workspace-frame]")
    .filter({ visible: true });
  await expect(
    frames.and(page.locator(viewportFrame("desktop"))),
  ).toBeVisible();
  for (const frame of await frames.all()) {
    await expect(frame.contentFrame().locator("h1")).toHaveText("After screen");
    await frame
      .contentFrame()
      .locator("body")
      .evaluate(async () => {
        await document.fonts.ready;
      });
  }
  await page.screenshot({ path: info.outputPath("1280-Current.png") });
  expect(failures).toEqual([]);
  expect(requests.some((url) => url.includes("/mokly-viewer/events"))).toBe(
    false,
  );
  const changes = page
    .getByRole("group", { name: "Catalogue filter" })
    .getByRole("button", { name: /^Changes\s*0$/u });
  await changes.click();
  await expect(changes).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("No changes found.", { exact: true }),
  ).toBeVisible();
  expect(requests.filter((url) => url.startsWith(generation.href))).toEqual([]);
  await expect(
    stat(path.join(additionsCopy.directory, generation.pathname)),
  ).rejects.toMatchObject({ code: "ENOENT" });
});
