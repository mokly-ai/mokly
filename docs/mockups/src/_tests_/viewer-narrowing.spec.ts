import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";

import { manyPath } from "../screens/product/viewer/presence-destinations";

import { screenFile } from "./catalogue-paths";

/**
 * What the drawings' full bar gives up as it narrows, in both schemes: the
 * pill's short SHA with its divider, and then the compact bar with More.
 * History draws its clock alone and the pill names no state at any width.
 */

const size = { width: 1440, height: 900 } as const;

test("with people the full bar drops the SHA on a wider bar", async ({
  page,
}) => {
  await page.setViewportSize(size);
  await page.goto(pathToFileURL(screenFile(manyPath, "desktop")).href);
  const viewer = page.locator(".mokly-viewer");
  const history = viewer
    .getByRole("button", { name: "History", exact: true })
    .filter({ visible: true });
  const sha = viewer.locator(
    ".fo-package-slot-center:not(.fo-package-slot-compact) .fo-canvas-pill .mono-value",
  );
  await expect(sha).toBeVisible();
  await page.setViewportSize({ width: 1378, height: size.height });
  await expect(sha).toBeHidden();
  await expect(history).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  const url = (screen: string, state?: string) =>
    pathToFileURL(
      screenFile(
        "app/viewer/" + screen + (state ? "/" + state : ""),
        "desktop",
        scheme,
      ),
    ).href;
  const label = `desktop ${scheme}` as const;

  test(
    "the full bar with New branch's + keeps the SHA at 1210px, then drops it with its divider, and draws History's clock alone: " +
      label,
    async ({ page }) => {
      await page.goto(url("branch"));
      const viewer = page.locator(".mokly-viewer");
      const pill = viewer.locator(
        ".fo-package-slot-center:not(.fo-package-slot-compact) .fo-canvas-pill",
      );
      const history = viewer
        .getByRole("button", { name: "History", exact: true })
        .filter({ visible: true });
      const more = viewer.getByRole("button", {
        name: "More",
        exact: true,
      });
      // Each width sits between two of the bar's rules, widest first. The
      // drawing's reader can start a branch, so each rule counts the +.
      for (const [width, shown] of [
        [1210, { sha: true }],
        [1204, { sha: false }],
        [1100, { sha: false }],
      ] as const) {
        await page.setViewportSize({ width, height: size.height });
        const at = ` at ${width}px`;
        await expect(history, "History" + at).toHaveText("");
        await expect(pill.locator(".mono-value"), "SHA" + at).toBeVisible({
          visible: shown.sha,
        });
        // The divider stands only before the SHA, so it gives way with it.
        await expect(
          pill.locator(".fo-canvas-pill-rule"),
          "divider" + at,
        ).toBeVisible({ visible: shown.sha });
        await expect(pill.locator(".fo-state-mark"), "mark" + at).toHaveCount(
          0,
        );
        await expect(more, "More" + at).toBeHidden();
      }
      await page.goto(url("branch"));
      await page.setViewportSize({ width: 1052, height: size.height });
      await expect(more).toBeVisible();
      await expect(history).toHaveCount(0);
    },
  );
}
