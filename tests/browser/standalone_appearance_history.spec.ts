import { expect, type Page } from "@playwright/test";

import { expectCanvasFrames } from "./appearance_assertions.js";
import { shellRoot } from "./browse_assertions.js";
import { test } from "./browser_test.js";

const welcome = "/view/example/screens/welcome/";
const details = "/view/example/screens/details/";
const select = "[data-mokly-appearance-select]";

async function navigate(page: Page, route: string): Promise<void> {
  const url = new URL(route, page.url());
  const row = page.locator(
    `a[data-nav-row][data-route="${url.pathname.slice(6)}index.html"]`,
  );
  await row.evaluate((link, href) => link.setAttribute("href", href), route);
  await row.click();
  await expect(page).toHaveURL(url.href);
}

async function expectAppearance(
  page: Page,
  theme: "auto" | "light" | "dark",
  scheme = theme,
): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-mokly-theme", theme);
  await expect(page.locator(shellRoot)).toHaveAttribute(
    "data-mokly-color-scheme",
    scheme,
  );
  await expect(page.locator(select)).toHaveValue(theme);
  // The canvas keeps each frame's own scheme through every appearance.
  const entry = page.url().includes("welcome") ? "welcome" : "details";
  await expectCanvasFrames(page, `example/screens/${entry}`, true);
}

test("an address names the previews and never the appearance across navigation, Back and Forward", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${welcome}?scheme=dark`);
  await expect(page.locator("[data-mokly-search]")).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dataset["historyProbe"] = "same";
  });
  await expectAppearance(page, "auto", "dark");

  // A destination without a scheme keeps the previews.
  await navigate(page, details);
  await expectAppearance(page, "auto", "dark");
  await page.goBack();
  await expect(page).toHaveURL(new RegExp("welcome/\\?scheme=dark$"));
  await expectAppearance(page, "auto", "dark");

  // A choice sets the appearance and the previews, and an address after it
  // sets the previews alone.
  await page.locator(select).selectOption("light");
  await expectAppearance(page, "light", "light");
  await navigate(page, `${details}?scheme=dark`);
  await expectAppearance(page, "light", "dark");
  await page.goBack();
  await expectAppearance(page, "light", "dark");
  await page.goForward();
  await expect(page).toHaveURL(new RegExp("details/\\?scheme=dark$"));
  await expectAppearance(page, "light", "dark");
  await expect(page.locator("html")).toHaveAttribute(
    "data-history-probe",
    "same",
  );
  expect(await page.evaluate(() => localStorage.getItem("mokly:theme"))).toBe(
    "light",
  );
});

test("under Auto, a system change sets the previews after a scheme address", async ({
  page,
}) => {
  // One system change, whose result shows: the previews leave the scheme
  // that the address named.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${welcome}?scheme=dark`);
  await expect(page.locator("[data-mokly-search]")).toBeVisible();
  await expectAppearance(page, "auto", "dark");
  const historyLength = await page.evaluate(() => history.length);
  await page.emulateMedia({ colorScheme: "light" });
  await expectAppearance(page, "auto", "light");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  expect(
    await page.evaluate(() => localStorage.getItem("mokly:theme")),
  ).toBeNull();
});
