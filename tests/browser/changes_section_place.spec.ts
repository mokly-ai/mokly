/**
 * Which entries have the Changes section of the Browse tab, on the copied
 * comparison output. A changed screen has a version before and after, so it
 * has the section, and its comparison details start closed. An added and a
 * removed screen have one version, so they have no section, and the change
 * stepper still counts them.
 */

import { expect } from "@playwright/test";

import { changeStepper } from "./changes_section_ui.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  awaitRoutedDetail,
  comparisonIndex,
  modeButton,
  snapshotOf,
} from "./comparison_ui.js";
import { openChanges, openPanelTab } from "./panel_actions.js";
import { changesSection } from "./panel_parts.js";

test.use({ viewport: { width: 1600, height: 1000 } });

test("a changed screen has the Changes section, whose comparison details start closed", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.changed}/`);
  const section = await openChanges(page);
  await expect(modeButton(page, "Current")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const evidence = section.locator("[data-workspace-evidence]");
  await expect(section.getByText("Comparison details")).toBeVisible();
  await expect(evidence).toBeHidden();
  await section.getByText("Comparison details").click();
  await expect(evidence).toBeVisible();
});

test("an added and a removed screen have the change stepper and no Changes section", async ({
  page,
  request,
  baseURL,
}) => {
  const snapshot = snapshotOf(
    await comparisonIndex(request, baseURL),
    comparisonPaths.removedScreen,
  );
  await page.goto(`/view/${comparisonPaths.added}/`);
  await awaitRoutedDetail(page, comparisonPaths.added);
  await openPanelTab(page, "Browse");
  await expect(changeStepper(page)).toBeVisible();
  await expect(changesSection(page)).toHaveCount(0);

  await page.goto(
    `/view/${comparisonPaths.removedScreen}/?snapshot=${snapshot}`,
  );
  await openPanelTab(page, "Browse");
  await expect(changeStepper(page)).toBeVisible();
  await expect(page.locator("[data-workspace-status]")).toHaveText("Removed");
  await expect(changesSection(page)).toHaveCount(0);
});
