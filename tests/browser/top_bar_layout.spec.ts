import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

test.use({ colorScheme: "light" });

async function render(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await renderWithShellStyles(
    page,
    new URL("./top_bar_layout_entry.tsx", import.meta.url),
  );
}

for (const [name, width] of [
  ["desktop", 1440],
  ["mobile", 390],
] as const) {
  test(`${name}: the tag picker escapes the search row and the brand keeps its colours`, async ({
    page,
  }) => {
    await render(page, width);
    const bar = page.getByRole("banner");
    const brand = bar.getByRole("link", { name: "Mokly", exact: true });
    await expect(bar.locator("[data-mokly-menu]")).toHaveCount(0);
    await expect(brand).toHaveCSS("color", "rgb(18, 18, 20)");
    await expect(brand.locator(".mbk-mark")).toHaveCSS(
      "color",
      "rgb(18, 183, 106)",
    );
    await expect(brand.locator(".mbk-mark-rules")).toHaveCSS(
      "stroke",
      "rgb(4, 19, 11)",
    );
    const wordmark = brand.locator(".mbk-name");
    if (name === "desktop")
      await expect(wordmark).toHaveCSS("color", "rgb(18, 18, 20)");
    else await expect(wordmark).toBeHidden();

    const panel = page.locator(".mbk-search .mbk-tag-picker");
    await expect(panel).toHaveCount(1);
    for (const tag of ["forms", "onboarding", "guides"]) {
      const chip = panel.getByRole("button", { name: tag, exact: true });
      const box = (await chip.boundingBox())!;
      const reached = await page.evaluate(
        ({ x, y }) =>
          document.elementFromPoint(x, y)?.closest(".mbk-tag-picker") instanceof
          HTMLElement,
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      );
      expect(reached, `${tag}: the picker panel is clipped`).toBe(true);
    }
  });
}

test("the search keeps its placeholder on one line at both narrow widths", async ({
  page,
}) => {
  for (const width of [440, 366]) {
    await render(page, width);
    const field = page.getByRole("searchbox", { name: "Search catalogue" });
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute("placeholder", "Search");
    expect(
      (await field.locator("..").boundingBox())!.height,
    ).toBeLessThanOrEqual(38);
  }
});

test("catalogue section headings and inline controls keep their own type and width", async ({
  page,
}) => {
  await render(page, 1440);
  const summary = page.getByText("Screens", { exact: true });
  await expect(summary).toHaveCSS("font-size", "10.5px");
  await expect(summary).toHaveCSS("font-weight", "500");
  await expect(summary).toHaveCSS(
    "font-family",
    '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  );
  await expect(summary).toHaveCSS("letter-spacing", "0.63px");
  await expect(summary).toHaveCSS("line-height", "15.75px");
  for (const item of [
    page.getByRole("button", { name: "forms", exact: true }).last(),
    page.getByText("Changed", { exact: true }),
  ])
    expect((await item.boundingBox())!.width).toBeLessThan(150);
});

test("comparison modes fit a narrow viewport with a wider fallback font", async ({
  page,
}) => {
  await render(page, 390);
  await page.addStyleTag({
    content:
      ".mbk-compare-modes .mbk-compare-name, .mbk-compare-modes .mbk-compare-tile { font-family: Verdana, sans-serif !important }",
  });
  const modes = page.getByRole("group", { name: "Comparison mode" });
  const choices = modes.getByRole("button");
  await expect(choices).toHaveCount(5);
  await expect(choices.first()).toHaveCSS("font-family", "Verdana, sans-serif");
  const bounds = (await modes.boundingBox())!;
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
