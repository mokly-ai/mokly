/**
 * A host marker follows its own frame while Changes compares: the frames of
 * a row that does not compare stay on the canvas, and so do their markers.
 */

import { expect } from "@playwright/test";

import type { CatalogueReadModel } from "@mokly/viewer";

import { test } from "./browser_test.js";
import { awaitPaneDocuments } from "./comparison_sections.js";
import { chooseMode, showMode } from "./comparison_ui.js";
import { markerFixture } from "./viewer_marker_fixture.js";
import {
  expectMarkerAligned,
  expectMarkerState,
  expectMarkerUnavailable,
  openMarkerViewer,
  setViewerMarkers,
  variantInstance,
} from "./viewer_marker_test_helpers.js";
import { canvasFrame } from "./workspace_actions.js";

import type {} from "./viewer_harness.js";

const GENERATION = `mokly-viewer/diffs/generations/${"a".repeat(64)}/`;
const COMPARED = "pane/default";
const KEPT = "pane/second";

let fixture: Awaited<ReturnType<typeof markerFixture>>;
test.beforeAll(async () => {
  fixture = await markerFixture();
});
test.afterAll(async () => fixture?.close());

test("markers of a row that does not compare stay in Overlay, Difference and Swipe", async ({
  page,
}) => {
  // The build has no earlier version, so the test gives the one before.
  await page.route(`**/${GENERATION}snapshots/before/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Before</title><button>Earlier</button>",
    }),
  );
  await openMarkerViewer(page, fixture, false, {
    screenPath: COMPARED,
    viewport: "desktop",
  });
  await page.evaluate(
    ({ compared, generation }) => {
      const host = window.viewerHarness.get("one");
      const index = structuredClone(host.props.index) as CatalogueReadModel;
      index.changesStatus = "ready";
      index.baseCommit = "b".repeat(40);
      index.comparisonUrl = generation;
      for (const entry of [...index.screens, ...index.components]) {
        const changed = entry.path === compared;
        const kind = changed ? "changed" : "unmodified";
        entry.changes = { status: "ready", kind, included: changed };
        entry.views = entry.views.map((view) => ({
          ...view,
          comparison: { status: "ready", kind, eligible: changed },
        }));
      }
      // The detail carries each view's state and evidence.
      for (const entry of host.details["pane"]!.entries)
        entry.views = entry.views.map((view) => ({
          ...view,
          state: entry.path === compared ? "changed" : "unchanged",
          ignoredIds: [],
          resourceEvidence: view.resourceEvidence ?? {
            rules: [],
            resources: [],
          },
        }));
      host.props.index = index;
      host.render();
    },
    { compared: COMPARED, generation: GENERATION },
  );
  await setViewerMarkers(page, [
    { id: "compared", instance: variantInstance(fixture, "desktop", COMPARED) },
    { id: "kept", instance: variantInstance(fixture, "desktop", KEPT) },
  ]);
  await expectMarkerState(page, "compared", "visible");
  await expectMarkerState(page, "kept", "visible");

  const kept = `${canvasFrame("desktop")}[data-workspace-variant="${KEPT}"]`;
  for (const mode of ["Overlay", "Difference", "Swipe"] as const) {
    await showMode(page, mode, 4);
    await awaitPaneDocuments(page);
    await expectMarkerUnavailable(page, "compared", "comparison");
    await expectMarkerState(page, "kept", "visible");
    await expect(page.locator("[data-mokly-marker]")).toHaveCount(1);
    await expectMarkerAligned(page, "kept", kept, "Inside");
  }

  // Side by side hides every current frame.
  await chooseMode(page, "Side by side");
  await expectMarkerUnavailable(page, "kept", "comparison");
  await chooseMode(page, "Current");
  await expectMarkerState(page, "compared", "visible");
  await expectMarkerState(page, "kept", "visible");
});
