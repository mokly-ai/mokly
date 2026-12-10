import type { Locator } from "@playwright/test";

import { buildScenario } from "../build-scenario";
import { fillHistory } from "../database-fixture";
import { expect, open, test } from "../harness";

import { build, buildId } from "./build-fixtures";
import { publishedProject, publishedViewerReady } from "./support";

/**
 * The hairline a History row draws below itself, as the browser draws it:
 * the width of its line, or "none" when it draws no line.
 */
function hairline(row: Locator): Promise<string> {
  return row.evaluate((item) => {
    const after = getComputedStyle(item, "::after");
    return after.content === "none" || after.borderTopStyle !== "solid"
      ? "none"
      : after.borderTopWidth;
  });
}

test("History pins the open publication when its page holds only newer entries", async ({
  page,
}) => {
  const made = await publishedProject(page, "history-pinned");
  // More than one page of newer entries on the same branch, so History's one
  // page does not hold the publication that an old link opens.
  fillHistory(made.projectId, "main", 60);

  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  await page.getByTestId("viewer-history").click();
  const panel = page.getByTestId("viewer-panel-history");
  const rows = panel.getByRole("listitem");
  // One page of newer entries, and the open publication on its own.
  await expect(rows).toHaveCount(51);
  // The open publication stands first, pinned above the newer entries, with
  // a hairline between them.
  const first = rows.first();
  await expect(first).toContainText("Current publication");
  await expect(first.locator(".fo-canvas-row-pinned")).toHaveCount(1);
  await expect(panel.getByText("Current publication")).toHaveCount(1);
  await expect.poll(() => hairline(first)).toBe("1px");
  await expect(rows.nth(1).locator(".fo-canvas-row-pinned")).toHaveCount(0);
  await expect.poll(() => hairline(rows.nth(1))).toBe("none");
});

test("a pinned build that is History's only row draws no hairline", async ({
  page,
}) => {
  const scenario = await buildScenario(page, "history-pinned-alone");
  const { double, projectId } = scenario;
  // A cancelled build is not on History's page, and the page is empty, so
  // the build that the stage shows is History's one row.
  const id = buildId(230);
  double.builds.set(
    id,
    build({ id, projectId, state: "cancelled", canCancel: false }),
  );
  double.history = [];

  await open(page, scenario.buildAt(id));
  await page.getByTestId("viewer-history").click();
  const rows = page.getByTestId("viewer-panel-history").getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Not published");
  await expect(rows.first().locator(".fo-canvas-row-pinned")).toHaveCount(1);
  await expect.poll(() => hairline(rows.first())).toBe("none");
});
