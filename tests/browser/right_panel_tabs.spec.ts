/**
 * The right panel's tabs under the inspector design: Browse always, Inspect
 * where the entry has something to inspect, and Changes where the entry has
 * it, in that order. A full page load opens Browse, and Inspect when its
 * route names an instance. The selected tab survives in-shell navigation to
 * an entry that has it, and Browse returns where an entry lacks it. In
 * Changes a click on a frame selects nothing.
 */

import { expect, type Page } from "@playwright/test";

import { revealNavRow } from "./nav_reveal.js";
import {
  closeReadOnlyCatalogue,
  test,
} from "./serve_comparison_read_only_test.js";
import {
  canvasFrame,
  openInspectFold,
  openPanelSheet,
  openPanelTab,
} from "./workspace_actions.js";

test.afterAll(closeReadOnlyCatalogue);

/** The labels of the panel's tabs and the label of the selected one. */
async function expectTabs(
  page: Page,
  tabs: readonly string[],
  selected: string,
): Promise<void> {
  const strip = page.getByRole("tablist", { name: "Panel" });
  await expect(strip.getByRole("tab")).toHaveText([...tabs]);
  await expect(strip.getByRole("tab", { selected: true })).toHaveText(selected);
}

/** Open an entry through its catalogue row, inside the shell. */
async function openRow(page: Page, path: string): Promise<void> {
  const row = `a[data-nav-row][data-entry-id="${path}"]`;
  await revealNavRow(page, row);
  await page.locator(row).click();
  await expect(page).toHaveURL(new RegExp(`/view/${path}/(?:\\?|$)`, "u"));
}

test("a full page load opens Browse, the selected tab survives in-shell navigation to an entry that has it, and Browse returns where an entry lacks it", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.changed}/`);
  await expectTabs(page, ["Browse", "Inspect", "Changes"], "Browse");
  // Browse shows the entry, and Inspect the selection.
  const browse = page.getByRole("tabpanel", { name: "Browse" });
  const inspect = page.getByRole("tabpanel", { name: "Inspect" });
  await expect(
    browse.getByRole("switch", { name: "Highlight components" }),
  ).toBeVisible();
  await expect(inspect).toBeHidden();
  await openPanelTab(page, "Inspect");
  await expect(
    inspect.locator('[data-inspect-section="selection"]'),
  ).toBeVisible();
  await expect(browse).toBeHidden();
  await openPanelTab(page, "Changes");
  await expectTabs(page, ["Browse", "Inspect", "Changes"], "Changes");
  // Changes holds the comparison band and then the comparison details.
  const tab = page.getByRole("tabpanel", { name: "Changes" });
  await expect(
    tab.getByRole("group", { name: "Comparison mode" }),
  ).toBeVisible();
  await expect(tab.locator("[data-workspace-evidence]")).toBeVisible();
  await expect(browse).toBeHidden();

  // An unchanged screen has no Changes, and the shell then selects Browse.
  await openRow(page, changes.paths.unchanged);
  await expectTabs(page, ["Browse", "Inspect"], "Browse");
  // The strip shows Browse before the entry's details arrive, but the shell
  // keeps Changes until they show that the entry lacks it. The frames render
  // from the same details.
  await expect(page.locator(canvasFrame("mobile"))).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  await openRow(page, changes.paths.changed);
  await expectTabs(page, ["Browse", "Inspect", "Changes"], "Browse");

  // Inspect survives the way to another screen, and a document, which has
  // nothing to inspect, shows Browse alone.
  await openPanelTab(page, "Inspect");
  await openRow(page, changes.paths.unchanged);
  await expectTabs(page, ["Browse", "Inspect"], "Inspect");
  await openRow(page, changes.paths.currentDocument);
  await expectTabs(page, ["Browse"], "Browse");
  await openRow(page, changes.paths.unchanged);
  await expectTabs(page, ["Browse", "Inspect"], "Browse");

  // A full page load starts on Browse.
  await openPanelTab(page, "Inspect");
  await page.reload();
  await expectTabs(page, ["Browse", "Inspect"], "Browse");
});

test("a removed screen's previous version has Browse and Changes, and no Inspect", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.removedScreen}/`);
  await expectTabs(page, ["Browse", "Changes"], "Browse");
});

test("a route that names an instance opens Inspect, at a full page load and on a history step", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.component}/`);
  const usage = await openInspectFold(page, "usage");
  await usage
    .getByRole("link", { name: "Consumer screen", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/[?&]instance=[a-f0-9]{64}/u);
  const named = page.url();
  // A changed component renders in the consumer, so it also has Changes.
  const tabs = ["Browse", "Inspect", "Changes"];
  await expectTabs(page, tabs, "Inspect");
  await openPanelTab(page, "Browse");
  await page.reload();
  await expectTabs(page, tabs, "Inspect");

  // In-shell navigation keeps Browse, and a step back to the route that
  // names the instance selects Inspect again.
  await openPanelTab(page, "Browse");
  await openRow(page, changes.paths.unchanged);
  await expectTabs(page, ["Browse", "Inspect"], "Browse");
  await page.goBack();
  await expect(page).toHaveURL(named);
  await expectTabs(page, tabs, "Inspect");
});

test("in Changes a click on a frame selects nothing, and the canvas draws no selection", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.changed}/`);
  const frame = canvasFrame("mobile");
  await expect(page.locator(frame)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  const card = page.frameLocator(frame).getByText("Card content");
  const drawn = page.getByRole("img", { name: / selected, / });
  // In Inspect the click selects the Card.
  await openPanelTab(page, "Inspect");
  await card.click();
  await expect(drawn).toHaveCount(1);
  await openPanelTab(page, "Changes");
  await expect(drawn).toHaveCount(0);
  await openPanelTab(page, "Inspect");
  await page.keyboard.press("Escape");
  await expect(drawn).toHaveCount(0);
  await openPanelTab(page, "Changes");
  await card.click();
  await openPanelTab(page, "Inspect");
  await expect(drawn).toHaveCount(0);
  await expect(
    page.locator('[data-inspect-section="selection"]'),
  ).toContainText("Click an element on a frame to inspect it.");
});

test("the compact layout's dock names the panel's current tab, Browse first", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/view/${changes.paths.changed}/`);
  const dock = page.getByRole("group", { name: "Canvas controls" });
  await expect(dock.getByRole("button", { name: "Browse" })).toBeVisible();
  await openPanelSheet(page);
  await expectTabs(page, ["Browse", "Inspect", "Changes"], "Browse");
  await openPanelTab(page, "Changes");
  await page.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect(dock.getByRole("button", { name: "Changes" })).toBeVisible();
  await expect(dock.getByRole("button", { name: "Browse" })).toHaveCount(0);
});
