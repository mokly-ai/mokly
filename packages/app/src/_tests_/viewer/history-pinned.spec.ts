import { fillHistory } from "../database-fixture";
import { expect, open, test } from "../harness";

import { publishedProject, publishedViewerReady } from "./support";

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
  // The open publication stands first, pinned above the newer entries.
  const first = rows.first();
  await expect(first).toContainText("Current publication");
  await expect(first.locator(".fo-canvas-row-pinned")).toHaveCount(1);
  await expect(panel.getByText("Current publication")).toHaveCount(1);
  await expect(rows.nth(1).locator(".fo-canvas-row-pinned")).toHaveCount(0);
});
