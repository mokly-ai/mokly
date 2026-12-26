import { expect, type Locator } from "@playwright/test";

import { ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS } from "../helpers/fixture_timing.js";

import { test } from "./browser_test.js";
import { documentFavicon } from "./document_error_allowance.js";
import {
  LONG_NAMES,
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

/**
 * Whether the text of a part stays inside the part's own box and inside the
 * right panel, and whether it takes more than one line. Only the part's words
 * count, not a mark beside them.
 */
function textPlace(part: Locator) {
  return part.evaluate((element) => {
    const panel = element.closest('[aria-label="Panel"]');
    if (!panel) throw new Error("The part stands in the right panel.");
    const words = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const lines: DOMRect[] = [];
    while (words.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(words.currentNode);
      lines.push(...range.getClientRects());
    }
    const holds = (box: DOMRect) =>
      lines.every(
        ({ bottom, left, right, top }) =>
          left >= box.left &&
          right <= box.right &&
          top >= box.top - 1 &&
          bottom <= box.bottom + 1,
      );
    return {
      inPanel: holds(panel.getBoundingClientRect()),
      inPart: holds(element.getBoundingClientRect()),
      wraps: new Set(lines.map(({ top }) => Math.round(top))).size > 1,
    };
  });
}

test("a title, a story name and a variant name that are one long word wrap inside the narrow right panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`${host.url}/view/long-names/`);
  const panel = page.getByRole("region", { name: "Panel", exact: true });
  await expect.poll(async () => (await panel.boundingBox())?.width).toBe(284);
  const details = panel.getByRole("region", { name: "Details" });
  const variants = panel.getByRole("region", { name: "Variants" });
  const parts = {
    title: details.getByRole("heading", { name: LONG_NAMES.title }),
    story: details.getByText(LONG_NAMES.story, { exact: true }),
    variant: variants.getByRole("link", { name: LONG_NAMES.variant }),
  };
  for (const [name, part] of Object.entries(parts))
    expect(await textPlace(part), name).toEqual({
      inPanel: true,
      inPart: true,
      wraps: true,
    });
  // A row with one line keeps its height.
  const short = variants.getByRole("link", { name: "Short", exact: true });
  expect((await short.boundingBox())?.height).toBe(30);
  // A line wider than the panel makes its body scroll sideways.
  expect(
    await details.evaluate((element) => {
      const body = element.closest("[data-floating-scroll]");
      return body && body.scrollWidth - body.clientWidth;
    }),
  ).toBe(0);
});
