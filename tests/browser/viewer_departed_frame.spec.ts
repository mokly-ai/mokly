import { expect } from "@playwright/test";

import type { InstanceRef } from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import { readDetailEntry } from "../helpers/detail_files.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: '<action.Component label="Visible" /><a href="../../unowned.html">Leave</a>',
  });
});
test.afterAll(async () => fixture?.close());

/** The Action of the home screen in its Light view of each viewport. */
function homeActions(): InstanceRef[] {
  const home = readDetailEntry(fixture.details.current["home"]);
  return (["desktop", "mobile"] as const).map((viewport) => {
    const view = home.views.find(
      (candidate) =>
        candidate.viewport === viewport && candidate.colorScheme === "light",
    );
    if (view?.usage.status !== "ready") throw new Error("Expected ready usage");
    const action = view.usage.instances.find(({ id }) => id === "action");
    if (!action) throw new Error("Expected the Action");
    return {
      screenPath: home.entry.path,
      viewport,
      colorScheme: "light",
      key: action.key,
    };
  });
}

for (const target of ["highlight", "pick"] as const)
  test(`a link to a page outside the catalogue ends an instance ${target} in every frame`, async ({
    page,
  }) => {
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(() =>
      window.viewerHarness.start("one", {
        defaultSelection: { screenPath: "home", viewport: "both" },
      }),
    );
    // Each viewport has a Light and a Dark frame.
    await expect(
      page.locator('iframe[data-mokly-frame-state="ready"]'),
    ).toHaveCount(4);
    await awaitViewerWork(
      page,
      ({ instances, target }) => {
        const viewer = window.viewerHarness.get("one").ref.current;
        return window.holdViewerWork(
          target === "pick"
            ? viewer.startPick()
            : viewer.highlightInstances(instances),
        );
      },
      { instances: homeActions(), target },
    );
    const masks = page.locator(".mbk-highlight-layer");
    await expect(masks).toHaveCount(target === "pick" ? 4 : 2);

    const mobile = page.locator(
      'iframe[data-workspace-frame="mobile"][data-workspace-color-scheme="light"]',
    );
    await mobile.contentFrame().getByRole("link", { name: "Leave" }).click();
    await expect(masks).toHaveCount(0);
    await expect(
      mobile.contentFrame().getByRole("link", { name: "Unowned action" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.filter(({ name }) => /^(pick|error)/.test(name)),
      ),
    ).toEqual(
      target === "pick"
        ? [
            { name: "pick-start", value: null },
            { name: "pick-end", value: { reason: "navigation" } },
          ]
        : [],
    );
  });
