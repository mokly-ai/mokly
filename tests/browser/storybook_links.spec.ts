import { expect } from "@playwright/test";

import { ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS } from "../helpers/fixture_timing.js";

import { test } from "./browser_test.js";
import { documentFavicon } from "./document_error_allowance.js";
import {
  STORYBOOK_URL,
  storybookLinksFixture,
} from "./storybook_links_fixture.js";

let host: Awaited<ReturnType<typeof storybookLinksFixture>>;

test.beforeAll(async () => {
  test.setTimeout(ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS);
  host = await storybookLinksFixture();
});

test.beforeEach(({ allowBrowserError }) => {
  documentFavicon(allowBrowserError, host.url);
});

test("a built story page names its story and opens it in the published Storybook in a new tab", async ({
  context,
  page,
}) => {
  const story = `${STORYBOOK_URL}/?path=/story/example-menu--collapsed`;
  // The published Storybook is a third-party host, so the route answers for it.
  const opened: { url: string; referer: string | null }[] = [];
  await context.route(`${STORYBOOK_URL}/**`, async (route) => {
    const request = route.request();
    opened.push({
      url: request.url(),
      referer: await request.headerValue("referer"),
    });
    await route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Storybook</title>",
    });
  });
  await page.goto(`${host.url}/view/menu/`);
  const details = page.getByRole("region", { name: "Details" });
  await expect(details).toContainText(
    /Source\s*specs\/menu\.stories\.tsx\s*Story\s*Collapsed\s*Storybook\s*Open in Storybook \(opens in a new tab\)/u,
  );
  const link = details.getByRole("link", {
    name: "Open in Storybook (opens in a new tab)",
  });
  await expect(link).toHaveAttribute("href", story);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noreferrer");
  const tab = context.waitForEvent("page");
  await link.click();
  const storybook = await tab;
  await expect(storybook).toHaveURL(story);
  expect(await storybook.evaluate(() => window.opener === null)).toBe(true);
  expect(opened).toEqual([{ url: story, referer: null }]);
  await expect(page).toHaveURL(`${host.url}/view/menu/`);
  await storybook.close();
  // The new-tab label stays out of sight: Details look the same without it.
  const shown = await details.screenshot();
  // No reader can remove the label, so the script removes it to draw
  // Details without it.
  await link
    .getByText("(opens in a new tab)")
    .evaluate((label) => label.remove());
  await expect(
    details.getByRole("link", { name: "Open in Storybook", exact: true }),
  ).toBeVisible();
  expect(await details.screenshot()).toEqual(shown);
});
