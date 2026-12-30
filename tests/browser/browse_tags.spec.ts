import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { openSearch, searchCatalogue } from "./catalogue_search.js";

const detailsRow =
  'a[data-nav-row][data-route="example/screens/details/index.html"]';
const inspectorChip =
  '[data-inspect-section="details"] [data-mokly-tag="forms"]';
const panel = "#mb-tag-picker";
const search = "[data-mokly-search]";
const toggle = "[data-mokly-tag-toggle]";
const tourRow = 'a[data-nav-row][data-route="example/tour/index.html"]';
const welcomeRow =
  'a[data-nav-row][data-route="example/screens/welcome/index.html"]';

function chip(tag: string): string {
  return `${panel} [data-mokly-tag="${tag}"]`;
}

async function openPicker(page: Page): Promise<void> {
  await openSearch(page);
  await page.click(toggle);
  await expect(page.locator(panel)).toBeVisible();
  await expect(page.locator(toggle)).toHaveAttribute("aria-expanded", "true");
}

async function expectClosed(page: Page): Promise<void> {
  await expect(page.locator(panel)).toBeHidden();
  await expect(page.locator(toggle)).toHaveAttribute("aria-expanded", "false");
}

test("the picker enters, keeps, and clears a tag term", async ({ page }) => {
  await page.goto("/view/example/screens/welcome/");
  await expect(page.locator(tourRow)).toBeVisible();

  await openPicker(page);
  await expect(page.locator(chip("documents"))).toBeFocused();
  await page.click(chip("forms"));

  await expect(page.locator(search)).toHaveValue("tag:forms");
  await expectClosed(page);
  await expect(page.locator(toggle)).toBeFocused();
  await expect(page.locator(welcomeRow)).toBeVisible();
  await expect(page.locator(detailsRow)).toBeVisible();
  await expect(page.locator(tourRow)).toBeHidden();
  await expect(page.locator(inspectorChip)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(inspectorChip)).toHaveClass(/active/);

  await openPicker(page);
  await expect(page.locator(chip("forms"))).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(chip("forms"))).toHaveClass(/active/);
  await expect(page.locator(chip("onboarding"))).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(chip("forms"))).toBeFocused();

  await page.click(chip("forms"));
  await expect(page.locator(search)).toHaveValue("");
  await expectClosed(page);
  await expect(page.locator(tourRow)).toBeVisible();
});

test("Escape closes the open picker, keeps the query, and returns focus to its toggle", async ({
  page,
}) => {
  await page.goto("/view/example/tour/");
  await searchCatalogue(page, "welcome");
  await openPicker(page);
  await page.keyboard.press("Escape");

  await expectClosed(page);
  await expect(page.locator(toggle)).toBeFocused();
  await expect(page.locator(search)).toHaveValue("welcome");
});

test("each Escape closes one layer of the search, first the open picker and then the search", async ({
  page,
}) => {
  await page.goto("/view/example/tour/");
  await searchCatalogue(page, "welcome");
  await openPicker(page);
  await page.keyboard.press("Control+k");
  await expect(page.locator(search)).toBeFocused();
  await page.keyboard.press("Escape");

  await expectClosed(page);
  await expect(page.locator(search)).toBeVisible();
  await expect(page.locator(search)).toHaveValue("welcome");
  await expect(page.locator(toggle)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.locator(search)).toBeHidden();
  await expect(page.locator(search)).toHaveValue("");
});

test("a click outside closes the picker without taking focus", async ({
  page,
}) => {
  await page.goto("/");
  await openPicker(page);

  await page.click(search);

  await expectClosed(page);
  await expect(page.locator(search)).toBeFocused();
});

test("a tag of the Details rows closes the open picker and restores toggle focus", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  await expect(page.locator(inspectorChip)).toBeVisible();
  await openPicker(page);

  await page.locator(inspectorChip).click();

  await expect(page.locator(search)).toHaveValue("tag:forms");
  await expectClosed(page);
  await expect(page.locator(toggle)).toBeFocused();
});

test("the picker chips answer the arrow, Home, and End keys", async ({
  page,
}) => {
  await page.goto("/");
  await openPicker(page);
  await expect(page.locator(chip("documents"))).toBeFocused();
  await expect(page.locator(chip("documents"))).toHaveAttribute(
    "tabindex",
    "0",
  );
  for (const tag of ["forms", "guide", "onboarding", "team"])
    await expect(page.locator(chip(tag))).toHaveAttribute("tabindex", "-1");

  const tags = await page
    .locator(`${panel} [data-mokly-tag]`)
    .evaluateAll((chips) =>
      chips.map((chip) => chip.getAttribute("data-mokly-tag")!),
    );
  expect(tags).toEqual(["documents", "forms", "guide", "onboarding", "team"]);
  let previous = tags[0]!;
  for (const tag of [...tags.slice(1), tags[0]!]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(chip(tag))).toBeFocused();
    await expect(page.locator(chip(tag))).toHaveAttribute("tabindex", "0");
    await expect(page.locator(chip(previous))).toHaveAttribute(
      "tabindex",
      "-1",
    );
    await expect(
      page.locator(`${panel} [data-mokly-tag][tabindex="0"]`),
    ).toHaveCount(1);
    previous = tag;
  }
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(chip(tags.at(-1)!))).toBeFocused();
  await page.keyboard.press("Home");
  await expect(page.locator(chip(tags[0]!))).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.locator(chip(tags.at(-1)!))).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.locator(search)).toHaveValue(`tag:${tags.at(-1)!}`);
  await expectClosed(page);
  await expect(page.locator(toggle)).toBeFocused();
});

test("Space activates the focused picker chip natively", async ({ page }) => {
  await page.goto("/");
  await openPicker(page);
  const last = "team";
  await page.keyboard.press("End");
  await expect(page.locator(chip(last!))).toBeFocused();

  await page.keyboard.press(" ");

  await expect(page.locator(search)).toHaveValue(`tag:${last}`);
  await expectClosed(page);
  await expect(page.locator(toggle)).toBeFocused();
});

for (const [width, height] of [
  [1280, 260],
  [320, 330],
] as const)
  test(`the picker ends in the catalogue and scrolls to its last tag at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ height, width });
    await page.goto("/");
    await openPicker(page);

    const picker = await page.locator(panel).boundingBox();
    const column = await page.locator(".mbk-nav").boundingBox();
    if (!picker || !column)
      throw new Error("the picker and the catalogue must be laid out");
    const bottom = picker.y + picker.height;
    expect(bottom).toBeLessThanOrEqual(
      Math.min(height, column.y + column.height),
    );

    // The raw mouse scrolls nothing into view, so the wheel must.
    const last = page.locator(chip("team"));
    await page.mouse.move(picker.x + picker.width / 2, bottom - 20);
    await page.mouse.wheel(0, 1000);
    await expect
      .poll(async () => {
        const box = (await last.boundingBox())!;
        return box.y + box.height;
      })
      .toBeLessThanOrEqual(bottom);
    const end = (await last.boundingBox())!;
    await page.mouse.click(end.x + end.width / 2, end.y + end.height / 2);
    await expect(page.locator(search)).toHaveValue("tag:team");
    await expectClosed(page);
  });

for (const width of [1280, 390])
  test(`the picker drops from the search field at the field's width at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width });
    await page.goto("/");
    await openPicker(page);

    const sheet = await page.locator(panel).boundingBox();
    const field = await page.locator(".mbk-search").boundingBox();
    if (!sheet || !field)
      throw new Error("the picker and the field must be laid out");
    expect(sheet.width).toBeCloseTo(field.width, 0);
    expect(sheet.x).toBeCloseTo(field.x, 0);
    expect(sheet.y).toBeGreaterThanOrEqual(field.y + field.height);

    await page.click(chip("onboarding"));
    await expect(page.locator(search)).toHaveValue("tag:onboarding");
    await expectClosed(page);
  });
