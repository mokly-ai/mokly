import { expect } from "@playwright/test";

import {
  computedStyle,
  detailsRow,
  openScreensGroup,
  welcomeRow,
} from "./browse_assertions.js";
import { test } from "./browser_test.js";
import { openSearch, searchToggle } from "./catalogue_search.js";
import { missingResourceNotice } from "./document_error_allowance.js";

test("desktop catalogue navigation resizes and remembers its width", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1_280 });
  await page.goto("/");
  const nav = page.locator("[data-mokly-nav]");
  const handle = page.locator("[data-mokly-nav-resize]");
  await expect(handle).toBeVisible();
  await expect(handle).toHaveAttribute("role", "separator");

  const start = await nav.boundingBox();
  const grip = await handle.boundingBox();
  expect(start).not.toBeNull();
  expect(grip).not.toBeNull();
  // The floating catalogue starts 252px wide from the 1180px panel step up.
  expect(start?.width).toBeCloseTo(252, 0);
  if (!start || !grip) throw new Error("navigation resize bounds unavailable");
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 100);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 80, grip.y + 100);
  await page.mouse.up();
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(332, 0);

  await page.reload();
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(332, 0);

  await handle.focus();
  await page.keyboard.press("Home");
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(192, 0);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(208, 0);
  await page.keyboard.press("End");
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(480, 0);
  await expect(handle).toHaveAttribute("aria-valuenow", "480");
});

test("the catalogue filter spans the column in two equal segments", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1_280 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Catalogue" });
  const filter = nav.getByRole("group", { name: "Catalogue filter" });
  const column = await nav.boundingBox();
  const group = await filter.boundingBox();
  const all = await filter
    .getByRole("button", { name: "All", exact: true })
    .boundingBox();
  const changes = await filter
    .getByRole("button", { name: /^Changes/ })
    .boundingBox();
  if (!column || !group || !all || !changes)
    throw new Error("the catalogue filter must be laid out");
  // The same inset on both sides, apart from the column's 1px end border.
  const start = group.x - column.x;
  const end = column.x + column.width - (group.x + group.width);
  expect(Math.abs(start - end)).toBeLessThanOrEqual(1);
  expect(group.width).toBeGreaterThan(column.width * 0.85);
  expect(Math.abs(all.width - changes.width)).toBeLessThanOrEqual(1);
});

test("narrow viewports open the catalogue as a sheet from the dock", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 420 });
  await page.goto("/");
  await expect(page.locator("[data-mokly-nav]")).toBeHidden();
  await expect(page.locator("[data-mokly-nav-resize]")).toBeHidden();
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Catalogue" })
    .click();
  await expect(page.locator("[data-mokly-nav]")).toBeVisible();
  await expect(page.locator(".mbk[data-drawer]")).toHaveAttribute(
    "data-drawer",
    "open",
  );
  expect(await computedStyle(page, ".mbk-topbar", "position")).toBe("relative");
  expect(await computedStyle(page, ".mbk-topbar", "zIndex")).toBe("11");
  await openScreensGroup(page);
  await page.click(welcomeRow);
  await expect(page.locator("#mb-main h2")).toHaveText("Welcome");
  await expect(page.locator("[data-mokly-nav]")).toBeHidden();
});

test("the catalogue floats at 900px and is a sheet behind the dock below it", async ({
  page,
}) => {
  const dock = page.getByRole("group", { name: "Canvas controls" });
  await page.setViewportSize({ height: 900, width: 900 });
  await page.goto("/");
  await expect(page.locator("[data-mokly-nav]")).toBeVisible();
  await expect(page.locator("[data-mokly-nav-resize]")).toBeVisible();
  await expect(dock).toBeHidden();
  await page.setViewportSize({ height: 900, width: 899 });
  await expect(page.locator("[data-mokly-nav]")).toBeHidden();
  await expect(page.locator("[data-mokly-nav-resize]")).toBeHidden();
  await expect(dock).toBeVisible();
  await expect(page.locator("[data-mokly-menu]")).toHaveCount(0);
});

test("the narrow bar drops the name and fits its controls", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/");

  const bar = await page.locator(".mbk-topbar").evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(bar.scroll).toBeLessThanOrEqual(bar.client);
  await expect(page.locator(".mbk-brand .mbk-mark")).toBeVisible();
  await expect(page.locator(".mbk-brand .mbk-mark svg")).toBeVisible();
  await expect(page.locator(".mbk-brand .mbk-mark")).toHaveCSS("width", "22px");
  await expect(page.locator(".mbk-brand .mbk-mark svg")).toHaveCSS(
    "width",
    "22px",
  );
  await expect(page.locator(".mbk-brand .mbk-name")).toBeHidden();
  await expect(page.getByRole("link", { name: "Mokly" })).toBeVisible();
  // The dock opens the catalogue, so the bar has no menu button.
  await expect(page.locator("[data-mokly-menu]")).toHaveCount(0);
  // The search stands in the catalogue's sheet, which is closed.
  await expect(searchToggle(page)).toBeHidden();

  // Down to a 320px window the bar keeps Appearance inside its edge.
  await page.setViewportSize({ height: 700, width: 320 });
  const narrow = await page.locator(".mbk-topbar").evaluate((element) => {
    const box = (selector: string) =>
      element.querySelector(selector)!.getBoundingClientRect().toJSON() as {
        left: number;
        right: number;
        width: number;
      };
    return {
      client: element.clientWidth,
      scroll: element.scrollWidth,
      appearance: box(".mbk-appearance"),
    };
  });
  expect(narrow.scroll).toBeLessThanOrEqual(narrow.client);
  expect(narrow.appearance.right).toBeLessThanOrEqual(320);

  await page.setViewportSize({ height: 800, width: 1_280 });
  await expect(page.locator(".mbk-brand .mbk-name")).toBeVisible();
});

test("the explicit not-found document keeps a usable shell", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  const response = await page.goto("/404.html");
  expect(response?.status()).toBe(200);
  await expect(page.locator("#mb-main h2")).toHaveText("Item not found");
  await openSearch(page);
});

test("missing routes keep the catalogue available", async ({
  page,
  baseURL,
  allowBrowserError,
}) => {
  allowBrowserError(
    missingResourceNotice(new URL("/view/unknown/", baseURL).href),
  );
  await page.goto("/view/unknown/");
  await expect(page.locator("#mb-main h2")).toHaveText("Item not found");
  await expect(page.locator("[data-mokly-nav]")).toBeVisible();
  await openScreensGroup(page);
  await page.click(welcomeRow);
  await expect(page.locator("#mb-main h2")).toHaveText("Welcome");
});

test("the shell is keyboard navigable with a skip link", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".mbk-skip-link")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(".mbk-skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#mb-main")).toBeFocused();
  await openScreensGroup(page);
  await page.locator(welcomeRow).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#mb-main h2")).toHaveText("Welcome");
  await expect(page.locator("#mb-main")).toBeFocused();
});

test("keyboard focus draws the glow on the skip link and a catalogue row", async ({
  page,
}) => {
  await page.goto("/");
  // Each glow as the shell declares it, read from a probe inside the shell.
  const glow = (property: string) =>
    page.locator(".mbk-body").evaluate((body, name) => {
      const probe = document.createElement("span");
      probe.className = "mbk-reset";
      probe.style.boxShadow = `var(${name})`;
      body.append(probe);
      const shadow = getComputedStyle(probe).boxShadow;
      probe.remove();
      return shadow;
    }, property);
  const outset = await glow("--mbk-focus-glow");
  const inset = await glow("--mbk-focus-glow-inset");
  expect(inset).toBe(`${outset} inset`);

  await page.keyboard.press("Tab");
  const skip = page.locator(".mbk-skip-link");
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("box-shadow", outset);
  await expect(skip).toHaveCSS("outline-style", "none");

  // A row of the scrolling tree draws the inset glow on its pill.
  await openScreensGroup(page);
  await page.locator(detailsRow).focus();
  await page.keyboard.press("Tab");
  const row = page.locator(welcomeRow);
  await expect(row).toBeFocused();
  await expect(row).toHaveCSS("box-shadow", "none");
  await expect(row).toHaveCSS("outline-style", "none");
  expect(
    await row.evaluate((link) => getComputedStyle(link, "::before").boxShadow),
  ).toBe(inset);

  // Forced colours drop every shadow, so focus takes the system outline.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(row).toHaveCSS("outline-style", "solid");
  await expect(row).toHaveCSS("outline-width", "2px");
});

test("in forced colors the panel's lone tab shows its whole focus outline and its selected rule", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  // A Markdown document has no Inspect and no Changes, so Browse fills the
  // strip, which clips what stands outside it.
  await page.goto("/view/example/workspace-guide/");
  const strip = page.getByRole("tablist", { name: "Panel" });
  await expect(strip.getByRole("tab")).toHaveText(["Browse"]);
  const tab = strip.getByRole("tab", { name: "Browse" });
  // A key moves the focus to the tab, so the tab shows its focus.
  await tab.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(tab).toBeFocused();
  await expect(tab).toHaveCSS("outline-style", "solid");
  await expect(tab).toHaveCSS("outline-width", "2px");
  const marks = await tab.evaluate((element) => {
    const style = getComputedStyle(element);
    const rule = getComputedStyle(element, "::after");
    const reach =
      Number.parseFloat(style.outlineWidth) +
      Number.parseFloat(style.outlineOffset);
    const box = element.getBoundingClientRect();
    const clip = element.parentElement!.getBoundingClientRect();
    return {
      // How far the outline reaches past each edge of the strip.
      past: [
        clip.left - (box.left - reach),
        clip.top - (box.top - reach),
        box.right + reach - clip.right,
        box.bottom + reach - clip.bottom,
      ].map((distance) => Math.max(0, distance)),
      rule: rule.backgroundColor,
      ruleHeight: rule.height,
      outline: style.outlineColor,
    };
  });
  expect(marks.past).toEqual([0, 0, 0, 0]);
  // The rule takes the outline's system highlight, not the panel's colour.
  expect(marks.rule).toBe(marks.outline);
  expect(marks.ruleHeight).toBe("2px");
});
