import { expect, type Page } from "@playwright/test";

import type { InstanceRef } from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import { readDetailEntry } from "../helpers/detail_files.js";

import { test } from "./browser_test.js";
import { hold } from "./page_clock.js";
import { PICTURES } from "./screen_switch_actions.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: '<action.Component label="Visible" /><a href="../../unowned.html">Leave</a>',
    extra:
      'export const other = defineScreen({...metadata, path: "other", title: "Other", props: {}, render: () => <main><h1>Other</h1><action.Component label="Visible" /></main>});',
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

const MASKS = ".mbk-highlight-layer";

/** Open the four frames of the home screen and start an inspection there. */
async function inspectHome(
  page: Page,
  target: "highlight" | "pick",
): Promise<void> {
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
  await expect(page.locator(MASKS)).toHaveCount(target === "pick" ? 4 : 2);
}

/** The pick events and the errors that the host heard. */
const heard = (page: Page) =>
  page.evaluate(() =>
    window.viewerHarness
      .get("one")
      .events.filter(({ name }) => /^(pick|error)/.test(name)),
  );

const START = { name: "pick-start", value: null };
const END = { name: "pick-end", value: { reason: "navigation" } };

for (const target of ["highlight", "pick"] as const)
  test(`a link to a page outside the catalogue ends an instance ${target} in every frame`, async ({
    page,
  }) => {
    await inspectHome(page, target);
    const mobile = page.locator(
      'iframe[data-workspace-frame="mobile"][data-workspace-color-scheme="light"]',
    );
    await mobile.contentFrame().getByRole("link", { name: "Leave" }).click();
    await expect(page.locator(MASKS)).toHaveCount(0);
    await expect(
      mobile.contentFrame().getByRole("link", { name: "Unowned action" }),
    ).toBeVisible();
    expect(await heard(page)).toEqual(target === "pick" ? [START, END] : []);
  });

for (const target of ["highlight", "pick"] as const)
  test(`a switch to another screen ends an instance ${target} once, and a pick that starts under the old preview stays when that preview goes`, async ({
    page,
  }) => {
    await inspectHome(page, target);
    const ended = target === "pick" ? [START, END] : [];
    const held = await hold(page, /\/mokly-generated\/other\//u);
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .ref.current.select({ screenPath: "other" }),
    );
    await expect.poll(() => held.length).toBe(4);
    const pictures = page.locator(PICTURES);
    await expect(pictures).toHaveCount(4);
    await expect(page.locator(MASKS)).toHaveCount(0);
    expect(await heard(page)).toEqual(ended);

    await page.evaluate(() => {
      void window.viewerHarness.get("one").ref.current.startPick();
    });
    for (const route of held) await route.continue();
    await expect(pictures).toHaveCount(0);
    await expect(page.locator(MASKS)).toHaveCount(4);
    expect(await heard(page)).toEqual([...ended, START]);
  });
