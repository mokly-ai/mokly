import { expect, type Page } from "@playwright/test";

export const welcomeRow =
  'a[data-nav-row][data-route="example/screens/welcome/index.html"]';

export const detailsRow =
  'a[data-nav-row][data-route="example/screens/details/index.html"]';

export const tourRow = 'a[data-nav-row][data-route="example/tour/index.html"]';

/** The standalone shell's root, which carries its appearance and page marks. */
export const shellRoot = ".mbk[data-mokly-shell]";

export const appearance = ".mbk-topbar [data-mokly-appearance-control]";

export const appearanceSelect = "[data-mokly-appearance-select]";

export const face = (value: string) =>
  `[data-appearance-option="${value}"] .mbk-appearance-value`;

export const darkSurface = "rgb(17, 17, 19)";

export const formsChip =
  '[data-inspect-section="details"] [data-mokly-tag="forms"]';

export const accentFill = "rgb(6, 122, 69)";

export async function markPage(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as { __moklyMarker?: boolean }).__moklyMarker = true;
  });
}

export function hasMarker(page: Page): Promise<boolean> {
  return page.evaluate(
    () => (window as { __moklyMarker?: boolean }).__moklyMarker === true,
  );
}

/**
 * Navigation folders default closed away from their routes, so tests that
 * click a screen row from another page disclose its folders first — the same
 * gesture a reader uses.
 */
export async function openScreensGroup(page: Page): Promise<void> {
  const screens = 'details[data-nav-folder="folder:example/screens"]';
  for (const group of [
    page.locator(`details[data-nav-folder="folder:example"]:has(${screens})`),
    page.locator(screens),
  ]) {
    if ((await group.getAttribute("open")) === null)
      await group.locator(":scope > summary").click();
  }
  await expect(page.locator(welcomeRow)).toBeVisible();
}

/** Visible workspace toggle and retained legacy state agree. */
export async function expectSchemeSelected(
  page: Page,
  value: "dark" | "light",
): Promise<void> {
  // The shell root's mark is what every frame and caption follows. The control
  // may read Auto while resolving to the same scheme, so it is asserted where
  // an explicit choice was actually made.
  await expect(page.locator(shellRoot)).toHaveAttribute(
    "data-mokly-color-scheme",
    value,
  );
}

export function computedStyle(
  page: Page,
  selector: string,
  property:
    | "backgroundColor"
    | "boxShadow"
    | "display"
    | "position"
    | "textTransform"
    | "zIndex",
): Promise<string> {
  return page
    .locator(selector)
    .evaluate((element, name) => getComputedStyle(element)[name], property);
}

/**
 * A dark screen paints its edge on an `::after` overlay above the fragment, so
 * the hairline is read from the pseudo-element rather than the screen itself.
 */
export function overlayStyle(
  page: Page,
  selector: string,
  property: "boxShadow" | "position",
): Promise<string> {
  return page
    .locator(selector)
    .evaluate(
      (element, name) => getComputedStyle(element, "::after")[name],
      property,
    );
}
