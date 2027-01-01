/**
 * The change stepper on the canvas, on the Changes section catalogue, whose
 * Changes filter lists five entries: Added screen, Details screen, Tour and
 * Retired screen in Specs, then Badge in Components. The stepper reads an
 * entry's place and the count; its steps open the entry before and after it,
 * and keep the reader's frames and the selected tab; the ends of the list are
 * disabled; and an eligible entry that the filter does not list has a Changes
 * section without a stepper. The stepper stands left of the zoom pill, above
 * it on a narrow canvas, and above the dock on a phone.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { changesSectionPaths, test } from "./changes_section_test.js";
import {
  changeCount,
  changeStep,
  changeStepper,
  frameFigure,
} from "./changes_section_ui.js";
import { comparisonIndex, modeButton, snapshotOf } from "./comparison_ui.js";
import {
  closeOpenSheet,
  openCatalogueSheet,
  openChanges,
  openPanelSheet,
  openPanelTab,
} from "./panel_actions.js";
import { changesSection } from "./panel_parts.js";
import { expectFrameTakesInput, setFrames } from "./workspace_actions.js";

test.use({ viewport: { width: 1600, height: 1000 } });

/**
 * Expect the canvas to show Desktop · Dark alone, the frame that the reader
 * chose with the Frames filter.
 */
async function expectDesktopDarkAlone(page: Page): Promise<void> {
  await expect(frameFigure(page, "Desktop · Dark")).toBeVisible();
  for (const label of ["Desktop · Light", "Mobile · Light", "Mobile · Dark"])
    await expect(frameFigure(page, label)).toBeHidden();
}

/** Expect `name` to be the selected tab of the right panel. */
async function expectSelectedTab(
  page: Page,
  name: "Browse" | "Inspect",
): Promise<void> {
  await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
}

/** Whether a step's link takes focus, also one that no reader can see. */
function stepsTakeFocus(page: Page): Promise<boolean> {
  return page.locator("[data-change-stepper] a").evaluateAll((links) =>
    links.some((link) => {
      (link as HTMLElement).focus();
      return document.activeElement === link;
    }),
  );
}

/** The box of a shown element, in page pixels. */
async function shownBox(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element has no box");
  return { ...box, bottom: box.y + box.height, right: box.x + box.width };
}

test("Previous change and Next change open the listed change before and after, with the reader's frames and tab", async ({
  page,
}) => {
  await page.goto(`/view/${changesSectionPaths.details}/`);
  await setFrames(page, {
    desktop: true,
    dark: true,
    mobile: false,
    light: false,
  });
  await expect(changeCount(page)).toHaveText("Change 2 of 5");

  // Each destination's address names the kept Desktop viewport. An added
  // screen has no comparison, so it has the stepper without the section.
  await changeStep(page, "Previous change").click();
  await expect(page).toHaveURL(
    `/view/${changesSectionPaths.added}/?viewport=desktop`,
  );
  await expect(changeCount(page)).toHaveText("Change 1 of 5");
  await expectDesktopDarkAlone(page);
  await expectSelectedTab(page, "Browse");
  await expect(changesSection(page)).toHaveCount(0);
  // The first change has no change before it.
  await expect(changeStep(page, "Previous change")).toBeDisabled();

  // The stepper shows in Inspect too, and a step keeps that tab.
  await openPanelTab(page, "Inspect");
  await changeStep(page, "Next change").click();
  await expect(page).toHaveURL(
    `/view/${changesSectionPaths.details}/?viewport=desktop`,
  );
  await expect(changeCount(page)).toHaveText("Change 2 of 5");
  await expectDesktopDarkAlone(page);
  await expectSelectedTab(page, "Inspect");
});

test("the last change has no next change, and Previous change opens the removed screen before it", async ({
  page,
  request,
  baseURL,
}) => {
  const snapshot = snapshotOf(
    await comparisonIndex(request, baseURL),
    changesSectionPaths.retired,
  );
  await page.goto(`/view/${changesSectionPaths.badge}/`);
  await expect(changeCount(page)).toHaveText("Change 5 of 5");
  await expect(changeStep(page, "Next change")).toBeDisabled();

  await changeStep(page, "Previous change").click();
  await expect(page).toHaveURL(
    `/view/${changesSectionPaths.retired}/?snapshot=${snapshot}`,
  );
  await expect(changeCount(page)).toHaveText("Change 4 of 5");
});

test("an eligible entry that Changes does not list has the Changes section without a stepper", async ({
  page,
}) => {
  // Consumer screen stays Unmodified, and Badge, which it uses, changed.
  await page.goto(`/view/${changesSectionPaths.consumer}/`);
  await openChanges(page);
  await expect(modeButton(page, "Side by side")).toBeVisible();
  await expect(changeStepper(page)).toHaveCount(0);
});

test("the stepper stands left of the zoom pill, and above it where the canvas has no room beside it", async ({
  page,
}) => {
  await page.goto(`/view/${changesSectionPaths.details}/`);
  const zoom = page.getByRole("group", { name: "Zoom", exact: true });
  let stepper = await shownBox(changeStepper(page));
  let pill = await shownBox(zoom);
  expect(stepper.right).toBeLessThan(pill.x);
  expect(pill.x - stepper.right).toBeLessThanOrEqual(12);
  expect(Math.abs(stepper.bottom - pill.bottom)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1020, height: 800 });
  await expect
    .poll(async () => {
      stepper = await shownBox(changeStepper(page));
      pill = await shownBox(zoom);
      return stepper.bottom < pill.y;
    })
    .toBe(true);
});

test.describe("in the compact layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the stepper stands above the dock, inside the screen", async ({
    page,
  }) => {
    await page.goto(`/view/${changesSectionPaths.details}/`);
    const stepper = await shownBox(changeStepper(page));
    const dock = await shownBox(
      page.getByRole("group", { name: "Canvas controls" }),
    );
    expect(stepper.bottom).toBeLessThan(dock.y);
    expect(stepper.x).toBeGreaterThanOrEqual(0);
    expect(stepper.right).toBeLessThanOrEqual(390);
  });

  test("the stepper hides under an open sheet, so its steps take no focus", async ({
    page,
  }) => {
    await page.goto(`/view/${changesSectionPaths.details}/`);
    await expect(changeStepper(page)).toBeVisible();
    expect(await stepsTakeFocus(page)).toBe(true);
    await openPanelSheet(page);
    await expect(changeStepper(page)).toBeHidden();
    expect(await stepsTakeFocus(page)).toBe(false);
    await closeOpenSheet(page);
    await expect(changeStepper(page)).toBeVisible();
    await openCatalogueSheet(page);
    await expect(changeStepper(page)).toBeHidden();
    expect(await stepsTakeFocus(page)).toBe(false);
  });

  test("the stepper gives its place to the pill that names the selection", async ({
    page,
  }) => {
    await page.goto(`/view/${changesSectionPaths.details}/`);
    await openPanelTab(page, "Inspect");
    await closeOpenSheet(page);
    await expect(changeStepper(page)).toBeVisible();
    const frame = page.frameLocator("iframe:visible").first();
    await expectFrameTakesInput(frame.owner());
    await frame.locator("body > *").first().click();
    await expect(page.locator("[data-selection-pill]")).toBeVisible();
    await expect(changeStepper(page)).toBeHidden();
  });
});
