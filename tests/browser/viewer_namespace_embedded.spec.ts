import { expect } from "@playwright/test";

import type { CatalogueReadModel, MoklyViewerProps } from "@mokly/viewer";

import { CATALOGUE_INDEX_VERSION } from "../../packages/viewer/src/catalogue/index_reader.js";
import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture();
});
test.afterAll(async () => {
  await fixture?.close();
});

for (const source of ["object", "url"] as const)
  test(`the embedded ${source} loader reports a typed version failure`, async ({
    page,
  }) => {
    const version = 3;
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.route("**/old-catalogue.json", (route) =>
      route.fulfill({ json: { schemaVersion: version } }),
    );
    await page.evaluate(
      ({ source, version }) => {
        const host = window.viewerHarness.start("one");
        const catalogue = {
          schemaVersion: version,
        } as unknown as CatalogueReadModel;
        if (source === "object")
          host.props = {
            ...host.props,
            index: catalogue,
            baseUrl: location.origin,
          };
        else {
          host.props = {
            ...host.props,
            index: new URL("/old-catalogue.json", location.href),
          } as MoklyViewerProps;
          delete host.props.baseUrl;
        }
        host.render();
      },
      { source, version },
    );
    const message = "This catalogue needs a compatible viewer";
    await expect(page.getByRole("alert")).toContainText(message);
    expect(
      await page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.filter((event) => event.name === "error")
          .map((event) => event.value),
      ),
    ).toEqual([
      {
        code: "version",
        message,
        details: `Unsupported Mokly catalogue version ${version}; this viewer supports version ${CATALOGUE_INDEX_VERSION}.`,
      },
    ]);
    await expect(page.locator("#one iframe")).toHaveCount(0);
  });
