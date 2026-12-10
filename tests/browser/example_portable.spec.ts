import { expect, type Request } from "@playwright/test";

import { viewRoute } from "@mokly/viewer/data";

import { test } from "./browser_test.js";
import {
  assertCatalogueResource,
  catalogueFileUrl,
  catalogueResourceExists,
} from "./design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";

const WELCOME = "example/screens/welcome";
const DETAILS = "example/screens/details";
const GUIDE = "example/workspace-guide";
const SETTINGS = "example/screens/workspace-settings";

for (const viewport of ["mobile", "desktop"] as const) {
  test.describe(`${viewport} portable demo`, () => {
    test.use({
      javaScriptEnabled: false,
      viewport:
        viewport === "mobile"
          ? { width: 390, height: 844 }
          : { width: 1440, height: 1000 },
    });
    test.beforeEach(({ allowBrowserError, baseURL }) => {
      documentFavicon(allowBrowserError, baseURL!);
    });

    test("standalone links navigate across screens, a saved variant, and guidance without JavaScript", async ({
      page,
    }) => {
      const link = (name: string) =>
        page.getByRole("link", { name, exact: true });
      const screen = (entry: string) =>
        catalogueFileUrl(viewRoute(entry, viewport, "light")).href;
      const guide = catalogueFileUrl(`${GUIDE}/index.html`).href;
      await page.goto(screen(WELCOME));
      await link("Open the details screen").click();
      await expect(page).toHaveURL(`${screen(DETAILS)}#details`);
      await link("Return to welcome")
        .and(page.locator(".example-text-link"))
        .click();
      await expect(page).toHaveURL(screen(WELCOME));
      await link("Read the workspace guide").click();
      await expect(page).toHaveURL(guide);
      await link("Your first visit").click();
      await expect(page).toHaveURL(`${guide}#your-first-visit`);
      await link("welcome screen").click();
      await expect(page).toHaveURL(
        catalogueFileUrl(viewRoute(WELCOME, "desktop", "light")).href,
      );
      await page.goto(screen(SETTINGS));
      await link("See the disabled action").click();
      await expect(page).toHaveURL(
        catalogueFileUrl(
          viewRoute("example/components/action/disabled", viewport, "light"),
        ).href,
      );
      await expect(
        page.getByRole("button", { name: "Continue" }),
      ).toBeDisabled();
    });

    test("demo documents load their links and resources within the catalogue output", async ({
      page,
    }) => {
      const exists = new Map<string, boolean>();
      for (const [route, heading] of [
        [viewRoute(WELCOME, viewport, "light"), "Welcome to Mokly"],
        [viewRoute(SETTINGS, viewport, "light"), "Workspace settings"],
        [`${GUIDE}/index.html`, "Workspace guide"],
      ] as const) {
        const failed: string[] = [];
        const onFailed = (request: Request) => failed.push(request.url());
        page.on("requestfailed", onFailed);
        try {
          await page.goto(catalogueFileUrl(route).href);
          await expect(
            page.getByRole("heading", { name: heading, level: 1 }),
          ).toBeVisible();
          const urls = await page
            .locator("a[href], link[rel=stylesheet], img[src]")
            .evaluateAll((nodes) =>
              nodes.map((node) =>
                node instanceof HTMLImageElement
                  ? node.src
                  : (node as HTMLAnchorElement | HTMLLinkElement).href,
              ),
            );
          expect(urls.length, route).toBeGreaterThan(0);
          for (const url of new Set(urls)) {
            await assertCatalogueResource(url, page.url());
            if (!exists.has(url))
              exists.set(url, await catalogueResourceExists(page.request, url));
            expect.soft(exists.get(url), `${route}: ${url}`).toBe(true);
          }
          await page.evaluate(async () => {
            await document.fonts.ready;
          });
          expect.soft(failed, `${route} requests`).toEqual([]);
        } finally {
          page.off("requestfailed", onFailed);
        }
      }
    });
  });
}
