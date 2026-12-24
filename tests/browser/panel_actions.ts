/**
 * The right panel and the sheets of the compact layout in a browser spec:
 * the dock's controls, the panel's tabs, Browse and Inspect, the Changes
 * section of Browse with its fold, and the reveal of a control that the panel
 * holds.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { changesSection, dockButton, usageSection } from "./panel_parts.js";

/**
 * Close the open sheet of the compact layout, if one is open: the dock hides
 * while a sheet is open, and a sheet covers the canvas below it.
 */
export async function closeOpenSheet(scope: Page | Locator): Promise<void> {
  for (const name of ["Close panel", "Close catalogue"]) {
    const close = scope.getByRole("button", { name, exact: true });
    if (await close.isVisible()) await close.click();
  }
}

/**
 * Open the compact layout's catalogue sheet with the dock's Catalogue, in a
 * page or in one viewer root, after closing the panel's sheet.
 */
export async function openCatalogueSheet(scope: Page | Locator): Promise<void> {
  await closeOpenSheet(scope);
  await dockButton(scope, "Catalogue").click();
}

/** The dock's control of the right panel, which names the panel's current tab. */
function dockTab(scope: Page | Locator): Locator {
  return dockButton(scope, /^(?:Browse|Inspect)$/u);
}

/**
 * Open the compact layout's panel sheet with the dock's current tab, after
 * closing the catalogue's sheet.
 */
export async function openPanelSheet(scope: Page | Locator): Promise<void> {
  await closeOpenSheet(scope);
  await dockTab(scope).click();
}

/**
 * Select a tab of the right panel, Browse or Inspect, after opening the
 * panel's sheet in the compact layout.
 */
export async function openPanelTab(
  scope: Page | Locator,
  name: "Browse" | "Inspect",
): Promise<void> {
  const tab = scope.getByRole("tab", { name, exact: true });
  await revealInPanel(scope, tab);
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

/** Show the Changes section of the Browse tab, and return it. */
export async function openChanges(scope: Page | Locator): Promise<Locator> {
  await openPanelTab(scope, "Browse");
  const section = changesSection(scope);
  await expect(section).toBeVisible();
  return section;
}

/** Open the Comparison details fold of the Changes section, and return it. */
export async function openComparisonDetails(
  scope: Page | Locator,
): Promise<Locator> {
  const section = await openChanges(scope);
  const fold = section.locator("details[data-changes-details]");
  await expect(fold).toBeVisible();
  if ((await fold.getAttribute("open")) === null)
    await fold.locator(":scope > summary").click();
  await expect(fold).toHaveAttribute("open");
  return fold;
}

/**
 * Open the Props tab of Inspect's Selection, and return its body. Props shows
 * the props of the selection, so while nothing is selected this presses the
 * first frame's row in the Layers tree: a screen's first frame, or the frame
 * of a component's own example.
 */
export async function openPropsTab(scope: Page | Locator): Promise<Locator> {
  await openPanelTab(scope, "Inspect");
  const tab = scope.getByRole("tab", { name: "Props", exact: true });
  const frame = scope
    .getByRole("tree", { name: "Layers" })
    .getByRole("treeitem", { level: 1 })
    .first();
  await expect(tab.or(frame).first()).toBeVisible();
  if (!(await tab.isVisible())) await frame.click();
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  return scope.getByRole("tabpanel", { name: "Props", exact: true });
}

/** Show the Used by section at the end of the Browse tab, and return it. */
export async function openUsage(scope: Page | Locator): Promise<Locator> {
  const usage = usageSection(scope);
  await revealInPanel(scope, usage);
  await expect(usage).toBeVisible();
  return usage;
}

/**
 * Show a control of the right panel: in the compact layout the panel is a
 * sheet, which the dock opens while the control is hidden, and a control in
 * the tab that is not selected shows once its tab is. Until the shell renders
 * the control in a hidden tab, or shows the control or the way to it, the
 * dock's tab or the open catalogue sheet over the dock, it is still
 * rendering, so this waits.
 */
export async function revealInPanel(
  scope: Page | Locator,
  control: Locator,
): Promise<void> {
  const tab = dockTab(scope);
  const catalogue = scope.getByRole("button", {
    name: "Close catalogue",
    exact: true,
  });
  await expect
    .poll(
      async () =>
        (await control.first().isVisible()) ||
        (await tab.isVisible()) ||
        (await catalogue.isVisible()) ||
        (await hiddenBody(control)) !== undefined,
    )
    .toBe(true);
  if (await control.first().isVisible()) return;
  if ((await tab.isVisible()) || (await closeVisibleCatalogue(scope)))
    await openPanelSheet(scope);
  for (
    let body = await hiddenBody(control);
    body !== undefined;
    body = await hiddenBody(control)
  )
    await scope.locator(`[role="tab"][aria-controls="${body}"]`).click();
}

/**
 * The id of the outermost hidden tab body that holds the control, while the
 * control lies in a tab that is not selected: a tab of the right panel, or
 * Detail or Props of Inspect's Selection inside it.
 */
async function hiddenBody(control: Locator): Promise<string | undefined> {
  if (!(await control.count())) return undefined;
  const id = await control.first().evaluate((element) => {
    let hidden: string | null = null;
    for (
      let body = element.closest('[role="tabpanel"]');
      body;
      body = body.parentElement?.closest('[role="tabpanel"]') ?? null
    )
      if (body.hasAttribute("hidden")) hidden = body.id;
    return hidden;
  });
  return id ?? undefined;
}

/** Close an open catalogue sheet, and say whether one was open. */
async function closeVisibleCatalogue(scope: Page | Locator): Promise<boolean> {
  const close = scope.getByRole("button", {
    name: "Close catalogue",
    exact: true,
  });
  if (!(await close.isVisible())) return false;
  await close.click();
  return true;
}

/**
 * Wait until the motion of the right panel's height ends. A change of the
 * panel starts its motion after the layout of the next frame.
 */
export async function panelRests(scope: Page | Locator): Promise<void> {
  const panel = scope.getByRole("region", { name: "Panel", exact: true });
  await expect
    .poll(() =>
      panel.evaluate(async (element) => {
        for (let frame = 0; frame < 2; frame += 1)
          await new Promise((resolve) => requestAnimationFrame(resolve));
        return element.getAnimations().length;
      }),
    )
    .toBe(0);
}
