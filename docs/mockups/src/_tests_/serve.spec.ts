import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { FrameLocator, Page } from "@playwright/test";

import { viewHref } from "@mokly/viewer/data";

import { mockupsOrigin as origin } from "../../../../apps/mockups/src/_tests_/origins";

/** The served Browse address of one screen, derived from its path. */
function screenUrl(path: string): string {
  return origin + viewHref(path);
}
const screenshots = resolve(
  import.meta.dirname,
  "../../../../.context/mockups-smoke/served",
);

/** The renderer's wrapper, which carries a document's scheme and viewport. */
const wrapper = "[data-color-scheme][data-viewport]";

/**
 * The page of a canvas frame once it takes input. During a switch between two
 * screens, the frame also holds the old page's element as an inert picture,
 * and the new page is inert until it is ready, so a click on either is lost.
 */
const PAGE = 'iframe:not([aria-hidden="true"], [inert])';

/**
 * The document of one frame of a screen on Browse's canvas, by the label
 * that the frame shows, such as `Desktop · Light`. The canvas shows the
 * screen's Desktop and Mobile frames in Light and in Dark at once.
 */
function canvasFrame(page: Page, label: string): FrameLocator {
  return page.getByRole("figure", { name: label }).locator(PAGE).contentFrame();
}

/**
 * Wait until the live runtime of a frame renders its page. The runtime then
 * replaces the static body, so a press, a focus, or a value that comes
 * before can be lost.
 */
async function untilLive(frame: FrameLocator): Promise<void> {
  await expect
    .poll(() =>
      frame
        .locator("body")
        .evaluate((body) =>
          Object.keys(body).some((key) => key.startsWith("_reactListening")),
        )
        .catch(() => false),
    )
    .toBe(true);
}

test("browse a settings pane on the canvas in both schemes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(screenUrl("app/settings/project"));
  await expect(page.locator("iframe")).toHaveCount(4);
  for (const [label, viewport, scheme] of [
    ["Mobile · Light", "mobile", "light"],
    ["Desktop · Light", "desktop", "light"],
    ["Mobile · Dark", "mobile", "dark"],
    ["Desktop · Dark", "desktop", "dark"],
  ] as const) {
    const frame = canvasFrame(page, label);
    await expect(
      frame.locator('[data-mkc-screen="app/settings/project"]'),
    ).toBeVisible();
    await expect(frame.locator(wrapper)).toHaveAttribute(
      "data-color-scheme",
      scheme,
    );
    await expect(frame.locator(wrapper)).toHaveAttribute(
      "data-viewport",
      viewport,
    );
  }
  const desktop = canvasFrame(page, "Desktop · Light");
  await untilLive(desktop);
  await expect(desktop.locator(".fo-stage-canvas")).toBeVisible();
  await expect(desktop.locator('[role="dialog"]')).toBeVisible();
  await desktop
    .getByRole("link", { name: "Project API keys", exact: true })
    .click();
  await expect(page).toHaveURL(screenUrl("app/settings/project-keys"));
  expect(errors).toEqual([]);
});

test("every settings pane is reachable from the dialog rail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(screenUrl("app/settings/account"));
  mkdirSync(screenshots, { recursive: true });
  for (const [label, pane] of [
    ["Personal API keys", "personal-keys"],
    ["Signed-in apps", "signed-in-apps"],
    ["Workspace", "workspace"],
    ["Members", "members"],
    ["Billing", "billing"],
    ["Project", "project"],
    ["Project API keys", "project-keys"],
    ["Access", "access"],
    ["Delete project", "danger"],
    ["Account", "account"],
  ] as const) {
    const frame = canvasFrame(page, "Desktop · Light");
    await untilLive(frame);
    await frame
      .getByRole("navigation", { name: "Settings sections" })
      .getByRole("link", { name: label, exact: true })
      .click();
    await expect(page).toHaveURL(screenUrl("app/settings/" + pane));
    await expect(
      frame.locator('[data-mkc-screen="app/settings/' + pane + '"]'),
    ).toBeVisible();
  }
  await page.screenshot({
    path: resolve(screenshots, "settings-rail.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("account entry keeps keyboard focus and reaches sign in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(screenUrl("app/account/sign-up"));
  const frame = canvasFrame(page, "Desktop · Light");
  await expect(frame.locator(wrapper)).toHaveAttribute(
    "data-viewport",
    "desktop",
  );
  await untilLive(frame);
  await frame.getByLabel("Email", { exact: true }).fill("reviewer@example.com");
  await frame.getByLabel("Email", { exact: true }).press("Tab");
  await expect(
    frame.getByRole("button", { name: "Continue with email" }),
  ).toBeFocused();
  await frame
    .locator(".fo-account-switch")
    .getByRole("link", { name: "Sign in" })
    .click();
  await expect(page).toHaveURL(screenUrl("app/account/sign-in"));
  await expect(
    frame.getByRole("heading", { name: "Sign in to Mokly" }),
  ).toBeVisible();
});
