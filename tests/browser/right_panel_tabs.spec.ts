/**
 * The right panel's tabs under the inspector design: Browse always, then
 * Inspect where the entry has something to inspect. A full page load opens
 * Browse, and Inspect when its route names an instance. The selected tab
 * survives in-shell navigation to an entry that has it, and Browse returns
 * where an entry lacks it. While Browse shows a compare mode a click on a
 * frame selects nothing.
 */

import { expect, type Page } from "@playwright/test";

import { comparisonFrames, showMode } from "./comparison_ui.js";
import { revealNavRow } from "./nav_reveal.js";
import {
  browseTab,
  changesSection,
  dockButton,
  usageRow,
} from "./panel_parts.js";
import {
  closeReadOnlyCatalogue,
  test,
} from "./serve_comparison_read_only_test.js";
import {
  canvasFrame,
  openChanges,
  openPanelSheet,
  openPanelTab,
  openUsage,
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
  await expectTabs(page, ["Browse", "Inspect"], "Browse");
  // Browse shows the entry, and Inspect the selection.
  const browse = browseTab(page);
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
  // Browse holds the changed screen's Changes section.
  await openChanges(page);
  await expectTabs(page, ["Browse", "Inspect"], "Browse");

  // An unchanged screen has no Changes section. Its frames render from the
  // same details that decide the section.
  await openRow(page, changes.paths.unchanged);
  await expect(page.locator(canvasFrame("mobile"))).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  await expect(changesSection(page)).toHaveCount(0);
  await openRow(page, changes.paths.changed);
  await expect(changesSection(page)).toBeVisible();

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

test("Browse keeps its scroll place while Inspect shows, in the panel and in the sheet", async ({
  page,
  changes,
}) => {
  const browse = browseTab(page);
  /** How far the Browse tab stands from its top and from its end. */
  const place = () =>
    browse.evaluate((body) => {
      let scroller: Element = body;
      while (!/auto|scroll/u.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement!;
      const { clientHeight, scrollHeight, scrollTop } = scroller;
      return {
        moved: scrollTop > 0,
        toEnd: Math.round(scrollHeight - clientHeight - scrollTop),
      };
    });
  for (const viewport of [
    { width: 1440, height: 420 },
    { width: 390, height: 560 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`/view/${changes.paths.changed}/`);
    if (viewport.width < 900) await openPanelSheet(page);
    await expect(changesSection(page)).toBeVisible();
    await browse.hover();
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 2000);
        return place();
      })
      .toEqual({ moved: true, toEnd: 0 });
    await openPanelTab(page, "Inspect");
    await expect(browse).toBeHidden();
    await openPanelTab(page, "Browse");
    expect(await place()).toEqual({ moved: true, toEnd: 0 });
  }
});

test("a removed screen's previous version has Browse alone", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.removedScreen}/`);
  await expectTabs(page, ["Browse"], "Browse");
});

test("a route that names an instance opens Inspect, at a full page load and on a history step", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${changes.paths.component}/`);
  const usage = await openUsage(page);
  await usageRow(usage, "Consumer screen").first().click();
  await expect(page).toHaveURL(/[?&]instance=[a-f0-9]{64}/u);
  const named = page.url();
  const tabs = ["Browse", "Inspect"];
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

test("in a compare mode a click on a frame selects nothing, and the canvas draws no selection", async ({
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
  await showMode(page, "Side by side", 8);
  await expect(drawn).toHaveCount(0);
  await openPanelTab(page, "Inspect");
  await page.keyboard.press("Escape");
  await expect(drawn).toHaveCount(0);
  await openPanelTab(page, "Browse");
  await comparisonFrames(page)
    .last()
    .contentFrame()
    .getByText("Card content")
    .click();
  await openPanelTab(page, "Inspect");
  await expect(drawn).toHaveCount(0);
  await expect(
    page.locator('[data-inspect-section="selection"]'),
  ).toContainText("Click an element on a frame, or select a row in Layers.");
});

test("the compact layout's dock names the panel's current tab, Browse first", async ({
  page,
  changes,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/view/${changes.paths.changed}/`);
  await expect(dockButton(page, "Browse")).toBeVisible();
  await openPanelSheet(page);
  await expectTabs(page, ["Browse", "Inspect"], "Browse");
  await openPanelTab(page, "Inspect");
  await page.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect(dockButton(page, "Inspect")).toBeVisible();
  await expect(dockButton(page, "Browse")).toHaveCount(0);
});
