import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { untilFrameLoads } from "./frame_load.js";
import { expectDestination } from "./navigation_destination.js";
import { nestedScriptNotice } from "./navigation_error_allowances.js";
import {
  routeNavigationNestedFrame,
  startNavigationFixture,
  type NavigationFixture,
} from "./navigation_fixture.js";
import { canvasFrame } from "./workspace_actions.js";

let navigation: NavigationFixture;
test.beforeAll(async () => {
  navigation = await startNavigationFixture();
});
test.afterAll(async () => {
  await navigation?.close();
});

test("Back restores shell navigation after a frame follows a native link", async ({
  page,
  allowBrowserError,
}) => {
  allowBrowserError(nestedScriptNotice);
  await routeNavigationNestedFrame(page);
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  const element = page.locator(canvasFrame("mobile"));
  const frame = element.contentFrame();
  await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");

  const nativeUrl = await untilFrameLoads(element, () =>
    frame.getByRole("link", { name: "Unowned details", exact: true }).click(),
  );
  await expect(
    frame.getByRole("heading", { name: "Details destination" }),
  ).toBeVisible();
  await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
  expect(
    await element.evaluate(
      (iframe: HTMLIFrameElement) => iframe.contentDocument!.URL,
    ),
  ).toBe(nativeUrl);

  // Back changes the frame's joint history without a top-level load.
  await untilFrameLoads(element, () => page.evaluate(() => history.back()));
  await expect(
    frame.getByRole("link", { name: "MockLink details", exact: true }),
  ).toBeVisible();
  await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
  await frame
    .getByRole("link", { name: "MockLink details", exact: true })
    .click();
  await expectDestination(page);
});
