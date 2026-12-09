import { expect } from "@playwright/test";

import type {
  CatalogueReadModel,
  ElementRef,
  InstanceEvent,
} from "@mokly/viewer";

import { elementMapPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import { readDetailEntry } from "../helpers/detail_files.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";
import { canvasFrame } from "./workspace_actions.js";

test("Changes reports checked element references and an element pick keeps a frame link on the current page", async ({
  page,
}) => {
  const fixture = await viewerFixture({
    body: '<action.Component label="Visible" /><MockLink to="action">Open Action</MockLink>',
  });
  try {
    const home = readDetailEntry(fixture.details.current["home"]);
    const view = home.views.find(
      ({ viewport, colorScheme }) =>
        viewport === "desktop" && colorScheme === "light",
    )!;
    const mapUrl = new URL(elementMapPath(view.documentKey), fixture.frames.url)
      .href;
    const reference: ElementRef = {
      screenPath: "home",
      viewport: "desktop",
      colorScheme: "light",
      documentKey: view.documentKey,
      element: 1,
    };
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(() => {
      const host = window.viewerHarness.start("one", { cross: true });
      const catalogue = structuredClone(host.props.index) as CatalogueReadModel;
      catalogue.changesStatus = "ready";
      catalogue.baseCommit = "b".repeat(40);
      catalogue.comparisonUrl = `mokly-viewer/diffs/generations/${"a".repeat(64)}/`;
      for (const entry of catalogue.screens)
        entry.changes = {
          status: "ready",
          kind: "unmodified",
          included: true,
        };
      host.props.index = catalogue;
      host.render();
    });
    const changes = page.getByRole("tab", { name: "Changes" });
    await changes.click();
    await expect(changes).toHaveAttribute("aria-selected", "true");
    const [mapResponse] = await Promise.all([
      page.waitForResponse((response) => response.url() === mapUrl),
      page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .ref.current.select({ viewport: "desktop" }),
      ),
    ]);
    expect(mapResponse.status()).toBe(200);
    await expect(changes).toHaveAttribute("aria-selected", "true");
    const frame = page.frameLocator(`#one ${canvasFrame("desktop")}`);
    const button = frame.getByRole("button", { name: "Visible" });
    await button.hover();
    const latestEvent = (name: string) =>
      page.evaluate(
        (eventName) =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === eventName)?.value,
        name,
      );
    await expect
      .poll(() => latestEvent("hover"))
      .toMatchObject({
        instance: { screenPath: "home", viewport: "desktop" },
        element: reference,
      });
    await button.click();
    await expect
      .poll(() => latestEvent("click"))
      .toMatchObject({
        element: reference,
      } satisfies Partial<InstanceEvent>);
    await awaitViewerWork(page, () =>
      window.holdViewerWork(
        window.viewerHarness.get("one").ref.current.startPick("element"),
      ),
    );
    await frame.getByRole("link", { name: "Open Action" }).click();
    await expect
      .poll(() => latestEvent("pick-end"))
      .toEqual({
        reason: "selected",
        element: { ...reference, element: 2 },
      });
    await expect(
      frame.getByRole("link", { name: "Open Action" }),
    ).toBeVisible();
    expect(await latestEvent("navigate")).toBeUndefined();
    expect(await latestEvent("error")).toBeUndefined();
  } finally {
    await page.goto("about:blank");
    await fixture.close();
  }
});
