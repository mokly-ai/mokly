import { expect, type Page } from "@playwright/test";

import type {
  CatalogueReadModel,
  ElementRef,
  InstanceEvent,
} from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import { readDetailEntry } from "../helpers/detail_files.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";
import { canvasFrame } from "./workspace_actions.js";

const latestEvent = (page: Page, name: string) =>
  page.evaluate(
    (eventName) =>
      window.viewerHarness
        .get("one")
        .events.findLast((event) => event.name === eventName)?.value,
    name,
  );

/**
 * The element reference of the newest `hover` event, once the viewer holds
 * the frame's layers. Each poll moves the pointer inside the target, so the
 * frame sends a new `hover` event after the layers arrive.
 */
async function hoveredElement(
  page: Page,
  target: ReturnType<ReturnType<Page["frameLocator"]>["getByRole"]>,
): Promise<ElementRef> {
  let nudge = 0;
  await expect
    .poll(async () => {
      await target.hover({ position: { x: 4 + (nudge++ % 3), y: 4 } });
      const event = (await latestEvent(page, "hover")) as
        InstanceEvent | undefined;
      return event?.element ?? null;
    })
    .not.toBeNull();
  const event = (await latestEvent(page, "hover")) as InstanceEvent;
  return event.element!;
}

test("Changes reports listed element references and an element pick keeps a frame link on the current page", async ({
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
    const scope = {
      screenPath: "home",
      viewport: "desktop",
      colorScheme: "light",
      documentKey: view.documentKey,
    } as const;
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
    await page.evaluate(() =>
      window.viewerHarness
        .get("one")
        .ref.current.select({ viewport: "desktop" }),
    );
    await expect(changes).toHaveAttribute("aria-selected", "true");
    const frame = page.frameLocator(`#one ${canvasFrame("desktop")}`);
    const button = frame.getByRole("button", { name: "Visible" });
    const link = frame.getByRole("link", { name: "Open Action" });
    const reference = await hoveredElement(page, button);
    expect(reference).toEqual({ ...scope, element: expect.any(Number) });
    await expect
      .poll(() => latestEvent(page, "hover"))
      .toMatchObject({
        instance: { screenPath: "home", viewport: "desktop" },
        element: reference,
      });
    await button.click();
    await expect
      .poll(() => latestEvent(page, "click"))
      .toMatchObject({
        element: reference,
      } satisfies Partial<InstanceEvent>);
    const linked = await hoveredElement(page, link);
    expect(linked.element).not.toBe(reference.element);
    await awaitViewerWork(page, () =>
      window.holdViewerWork(
        window.viewerHarness.get("one").ref.current.startPick("element"),
      ),
    );
    await link.click();
    await expect
      .poll(() => latestEvent(page, "pick-end"))
      .toEqual({
        reason: "selected",
        element: { ...scope, element: linked.element },
      });
    await expect(link).toBeVisible();
    expect(await latestEvent(page, "navigate")).toBeUndefined();
    expect(await latestEvent(page, "error")).toBeUndefined();
  } finally {
    await page.goto("about:blank");
    await fixture.close();
  }
});
