/**
 * A light-only screen's Dark deep link resolves to its Light views in Serve.
 * A real background update that puts the screen in Changes through a
 * metadata edit, with every view unchanged, keeps the effective Light
 * status: Unmodified, Current, no comparison band, and no request.
 */

import { expect } from "@playwright/test";

import { store } from "./appearance_assertions.js";
import { expectNoComparison } from "./comparison_absence.js";
import { awaitRoutedDetail, expectNoCompareModes } from "./comparison_ui.js";
import { test } from "./serve_comparison_test.js";
import { selectedRequests } from "./serve_comparison_ui.js";
import { openPanelTab } from "./workspace_actions.js";

test("a light-only screen deep link keeps effective Light evidence through a background update", async ({
  page,
  changes,
}) => {
  const stable = changes.paths.unchanged;
  const requests = selectedRequests(page);
  await store(page, "dark");
  await page.goto(`/view/${stable}/?scheme=dark&comparison=side`);
  const head = page.locator('[data-inspect-section="details"]');
  await expect(head.locator("h2")).toHaveText("Stable screen");

  await changes.edit(
    `specs/${stable}.screen.html`,
    "---\ntitle: Stable screen\ndescription: The stable screen after review\ncolorSchemes: [light]\n---\n<h1>Stable screen</h1>",
    (index) => {
      const entry = index.screens.find((screen) => screen.path === stable);
      return (
        entry?.changes.status === "ready" &&
        entry.changes.included &&
        entry.views.every(
          (view) =>
            view.comparison.status === "ready" &&
            view.comparison.kind === "unmodified",
        )
      );
    },
  );

  // The Browse tab's head shows the entry's description.
  await openPanelTab(page, "Browse");
  await expect(head).toContainText("The stable screen after review");
  await expect(page.locator("[data-workspace-status]")).toHaveText(
    "Unmodified",
  );
  await awaitRoutedDetail(page, stable);
  await expectNoCompareModes(page);
  // The rejected deep link keeps the current frames: no mode, not even a
  // hidden one, and no frame compares.
  await expectNoComparison(page);
  await expect(page.locator("[data-mokly-appearance-select]")).toHaveValue(
    "dark",
  );
  await expect(page.locator('[data-view-changed="scheme"]')).toBeHidden();
  for (const frame of await page.locator("[data-workspace-frame]").all())
    await expect(frame).not.toHaveAttribute("src", /\.dark\.html$/u);
  expect(requests).toEqual([]);
});
