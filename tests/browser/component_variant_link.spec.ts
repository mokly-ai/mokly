import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  canvasFrame,
  expectFrameLoaded,
  expectFrameTakesInput,
} from "./workspace_actions.js";

const SETTINGS = "example/screens/workspace-settings";
const COMPONENT = "example/components/action";
const VARIANT = `${COMPONENT}/disabled`;

const desktopFrame = (entry: string) =>
  `${canvasFrame("desktop")}[data-workspace-variant="${entry}"]`;
const documentUrl = (entry: string) =>
  new RegExp(`/static/mokly-generated/${entry}/index\\.desktop\\.html$`, "u");

test("Browse follows a link to a saved variant while its stylesheet is held", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(`/view/${SETTINGS}/`);
  const row = page.locator(
    `a[data-nav-row][data-route="${COMPONENT}/index.html"]`,
  );
  const settings = page.locator(canvasFrame("desktop"));
  await expect(
    page.locator(`a[data-nav-row][data-route="${SETTINGS}/index.html"]`),
  ).toHaveAttribute("aria-current", "page");
  await expectFrameLoaded(settings, documentUrl(SETTINGS));
  const link = settings
    .contentFrame()
    .getByRole("link", { name: "See the disabled action" });
  await expect(link).toBeVisible();
  await expectFrameTakesInput(settings);

  let delayedRequests = 0;
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*.css", async (route) => {
    delayedRequests++;
    await released;
    await route.continue();
  });
  try {
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/view/${VARIANT}/$`, "u"));
    await expect(row).toHaveAttribute("aria-current", "page");
    await expect.poll(() => delayedRequests).toBeGreaterThan(0);
    const variant = page.locator(
      `.mbk-canvas-frame[data-selected] ${desktopFrame(VARIANT)}`,
    );
    await expect
      .poll(() =>
        variant.evaluate((element: HTMLIFrameElement) => {
          const doc = element.contentDocument;
          return doc ? { url: doc.URL, readyState: doc.readyState } : null;
        }),
      )
      .toEqual({
        url: expect.stringMatching(documentUrl(VARIANT)),
        readyState: expect.stringMatching(/^(?:loading|interactive)$/u),
      });
    release();
    await expectFrameLoaded(variant, documentUrl(VARIANT));
    await expect(
      variant.contentFrame().getByRole("button", { name: "Continue" }),
    ).toBeDisabled();
    const variants = page.locator('[data-inspect-section="variants"]');
    await expect(variants.locator('[aria-current="page"]')).toHaveText(
      "Disabled",
    );
    expect(delayedRequests).toBeGreaterThan(0);
  } finally {
    release();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});
