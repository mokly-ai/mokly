import { expect, type Page } from "@playwright/test";

import type {
  CatalogueReadModel,
  MoklyViewerProps,
  ViewerSelection,
} from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { useCaseStepFrame } from "./use_case_steps.js";
import type {} from "./viewer_harness.js";
import { startViewerPick } from "./viewer_pick.js";
import {
  canvasFrame,
  chooseOwnExample,
  expectFrameTakesInput,
  openVariant,
} from "./workspace_actions.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture();
});
test.afterAll(async () => {
  await fixture?.close();
});
test.beforeEach(async ({ page }) => {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
});

test("frame links and saved variant rows emit committed navigation, and the own example's row none", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one", { cross: true }));
  const frame = page.frameLocator(`#one ${canvasFrame("mobile")}`);
  await expectFrameTakesInput(frame.owner());
  await frame.getByRole("link", { name: "Open Action" }).click();
  await expect(
    page.locator("#one").getByRole("heading", { name: "Action", exact: true }),
  ).toBeVisible();
  const navigations = () =>
    page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "navigate")
        .map((event) => event.value),
    );
  const checked = page.locator(
    '#one [data-inspect-section="variants"] [data-checked]',
  );
  // The own example's row chooses its frame in place, so no route commits.
  await chooseOwnExample(page, "Action");
  await expect(checked).toHaveText("Action");
  expect(await navigations()).toEqual([
    expect.objectContaining({
      screenPath: "action",
      navigation: {
        screenPath: "action",
        target: { kind: "self" },
        activation: "primary",
      },
    }),
  ]);
  // A saved variant's row opens its own page, which commits its route.
  await openVariant(page, "Disabled");
  await expect(checked).toHaveText("Disabled");
  await expect.poll(async () => (await navigations()).length).toBe(2);
  expect((await navigations())[1]).toEqual(
    expect.objectContaining({ screenPath: "action/disabled" }),
  );
});

async function activateUnknownFrameLink(page: Page) {
  const link = page
    .frameLocator(canvasFrame("mobile"))
    .getByRole("link", { name: "Open Action" });
  await link.evaluate((element) =>
    element.setAttribute("data-mokly-link", "missing-entry"),
  );
  await expectFrameTakesInput(page.locator(canvasFrame("mobile")));
  await link.click();
}

test("an uncontrolled frame miss can be replaced by its committed selection", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one"));
  await activateUnknownFrameLink(page);
  await expect(
    page.getByRole("heading", { name: "Item not found", exact: true }),
  ).toBeVisible();

  await page.evaluate(() =>
    window.viewerHarness.get("one").ref.current.select({ screenPath: "home" }),
  );
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
});

test("a controlled frame miss reports only an error and keeps its display", async ({
  page,
}) => {
  await page.evaluate(() =>
    window.viewerHarness.start("one", { controlled: true }),
  );
  await activateUnknownFrameLink(page);

  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) =>
          ["error", "selection", "navigate"].includes(event.name),
        ),
    ),
  ).toEqual([
    {
      name: "error",
      value: {
        code: "frame",
        message: "The requested catalogue selection is unavailable.",
      },
    },
  ]);
});

test("Escape and navigation end active picks exactly once", async ({
  page,
}) => {
  await page.evaluate(() => window.viewerHarness.start("one", { cross: true }));
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  await startViewerPick(page);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() =>
    window.viewerHarness
      .get("one")
      .events.some((event) => event.name === "pick-end"),
  );
  await startViewerPick(page);
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    host.ref.current.select({ screenPath: "action" });
    host.ref.current.cancelPick();
  });
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "pick-end")
        .map((event) => event.value),
    ),
  ).toEqual([{ reason: "escape" }, { reason: "navigation" }]);
});

test("flow events preserve the screen key and identify the owning step", async ({
  page,
}) => {
  await page.evaluate(() => {
    const host = window.viewerHarness.start("one", { cross: true });
    const catalogue = structuredClone(host.props.index) as CatalogueReadModel;
    const home = catalogue.screens[0];
    if (!home || !("detailId" in home)) throw new Error("Missing Home parent");
    home.useCasePaths = ["tour"];
    catalogue.useCases = [
      {
        kind: "use-case",
        path: "tour",
        detailId: home.detailId,
        title: "Tour",
        tags: [],
        details: home.details,
        changes: home.changes,
        steps: [{ screenPath: "home" }, { screenPath: "home" }],
      },
    ];
    catalogue.tree = [...catalogue.tree, { kind: "entry", path: "tour" }];
    host.props = {
      ...host.props,
      index: catalogue,
      defaultSelection: { screenPath: "tour", viewport: "desktop" },
    } as MoklyViewerProps;
    host.render();
  });
  await page.waitForFunction(() =>
    Boolean(window.viewerHarness.get("one").ref.current),
  );
  await page.evaluate(async () => {
    await window.viewerHarness.get("one").ref.current.startPick();
  });
  await useCaseStepFrame(page, 2)
    .contentFrame()
    .getByText("Visible", { exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.find((event) => event.name === "click")?.value,
      ),
    )
    .toEqual(
      expect.objectContaining({
        instance: expect.objectContaining({
          screenPath: "home",
          viewport: "desktop",
          stepIndex: 1,
        }),
        frame: { entryPath: "tour", stepIndex: 1 },
      }),
    );
});

test("accepted controlled state and host Back/Forward do not echo proposals", async ({
  page,
}) => {
  await page.evaluate(() =>
    window.viewerHarness.start("one", { controlled: true, accept: true }),
  );
  await page.getByRole("link", { name: "Action", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Action", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    host.setSelection({
      ...host.props.selection!,
      screenPath: "home",
    } as ViewerSelection);
  });
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "selection"),
    ),
  ).toHaveLength(1);
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === "navigate"),
    ),
  ).toHaveLength(2);
});
