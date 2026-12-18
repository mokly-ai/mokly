import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";

import { manyPath } from "../screens/product/viewer/presence-destinations";

import { screenFile } from "./catalogue-paths";

/**
 * What the drawings' full bar gives up as it narrows, in both schemes: the
 * pill's short SHA, then History's label, then the pill's divider and the
 * words of its state, whose mark stays, and then the compact bar with More.
 * A ready viewer's bar draws the Comments control, whose room moves each of
 * its widths up by 4.25rem; the cloud's own bar draws none.
 */

const size = { width: 1440, height: 900 } as const;

test("with people the full bar drops the SHA before History's label", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1460, height: size.height });
  await page.goto(pathToFileURL(screenFile(manyPath, "desktop")).href);
  const viewer = page.locator(".mokly-viewer");
  const history = viewer
    .getByRole("button", { name: "History", exact: true })
    .filter({ visible: true });
  const sha = viewer.locator(
    ".fo-package-slot-center:not(.fo-package-slot-compact) .fo-canvas-pill .mono-value",
  );
  await expect(sha).toBeVisible();
  // At 1445px, the bar is between the SHA and History label thresholds.
  await page.setViewportSize({ width: 1445, height: size.height });
  await expect(sha).toBeHidden();
  await expect(history).toHaveText("History");
  await page.setViewportSize({ width: 1280, height: size.height });
  await expect(sha).toBeHidden();
  await expect(history).toHaveText("");
});

for (const scheme of ["light", "dark"] as const) {
  const url = (screen: string, state?: string) =>
    pathToFileURL(
      screenFile(
        "product/viewer/" + screen + (state ? "/" + state : ""),
        "desktop",
        scheme,
      ),
    ).href;
  const label = `desktop ${scheme}` as const;

  test(
    "the full bar with New branch's + keeps History's label and the SHA at 1278px, then drops them and the divider: " +
      label,
    async ({ page }) => {
      await page.goto(url("standalone"));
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
      // drawing's reader can start a branch, so each rule counts the +, and
      // the Comments control's room.
      for (const [width, shown] of [
        [1278, { label: "History", sha: true, rule: true }],
        [1272, { label: "History", sha: false, rule: true }],
        [1168, { label: "", sha: false, rule: true }],
        [1138, { label: "", sha: false, rule: false }],
      ] as const) {
        await page.setViewportSize({ width, height: size.height });
        const at = ` at ${width}px`;
        await expect(history, "History" + at).toHaveText(shown.label);
        await expect(pill.locator(".mono-value"), "SHA" + at).toBeVisible({
          visible: shown.sha,
        });
        // A ready branch's pill shows no words, and its divider gives way
        // at the same width as the words of another state.
        await expect(
          pill.locator(".fo-canvas-pill-rule"),
          "divider" + at,
        ).toBeVisible({ visible: shown.rule });
        await expect(
          pill.locator(".fo-top-state > .fo-state-mark"),
          "mark" + at,
        ).toBeVisible();
        await expect(more, "More" + at).toBeHidden();
      }
      // A failed publication's pill, in the cloud's own bar, shows its
      // words, which give way after History's label at the same width. The
      // cloud's own bar draws no Comments control, so its widths stay.
      await page.goto(url("standalone", "failed"));
      const words = page.locator(
        ".fo-canvas-pill.fo-full-bar-only .fo-top-state-detail",
      );
      await expect(words).toHaveText("Unable to publish");
      for (const [width, visible] of [
        [1100, true],
        [1070, false],
      ] as const) {
        await page.setViewportSize({ width, height: size.height });
        await expect(words, `the words at ${width}px`).toBeVisible({
          visible,
        });
      }
      await page.goto(url("standalone"));
      await page.setViewportSize({ width: 1120, height: size.height });
      await expect(more).toBeVisible();
      await expect(history).toHaveCount(0);
    },
  );
}
