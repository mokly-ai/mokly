import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { InstanceRef, MarkerCause, MarkerState } from "@mokly/viewer";

import { readDetailEntry } from "../helpers/detail_files.js";

import type { markerFixture } from "./viewer_marker_fixture.js";

import type {} from "./viewer_harness.js";

export type MarkerFixture = Awaited<ReturnType<typeof markerFixture>>;

export function screenInstance(
  fixture: MarkerFixture,
  viewport: "mobile" | "desktop",
  id: string,
): InstanceRef {
  const screen = readDetailEntry(fixture.details.current["home"]);
  const view = screen.views.find(
    (view) => view.viewport === viewport && view.colorScheme === "light",
  )!;
  if (view.usage.status !== "ready") throw new Error("Expected ready usage");
  return {
    screenPath: "home",
    viewport,
    colorScheme: "light",
    key: view.usage.instances.find((instance) => instance.id === id)!.key,
  };
}

/**
 * The Action instance of a saved variant of `pane`, `pane/second` unless
 * given, in one viewport's Light view: the canvas shows a component's
 * desktop views.
 */
export function variantInstance(
  fixture: MarkerFixture,
  viewport: "mobile" | "desktop" = "mobile",
  path = "pane/second",
): InstanceRef {
  const component = fixture.index.components.find(
    ({ path }) => path === "pane",
  )!;
  const variant = fixture.index.components
    .filter(
      (entry) => "variantOf" in entry && entry.variantOf === component.path,
    )
    .find((entry) => entry.path === path)!;
  const detail = readDetailEntry(
    fixture.details.current[component.path],
    variant.path,
  );
  const view = detail.views.find(
    (view) => view.viewport === viewport && view.colorScheme === "light",
  )!;
  if (view.usage.status !== "ready") throw new Error("Expected ready usage");
  return {
    screenPath: path,
    viewport,
    colorScheme: "light",
    key: view.usage.instances.find(
      (instance) => instance.componentId === "action",
    )!.key,
  };
}

/**
 * Open the viewer and wait until every frame that it shows is ready, so a
 * marker that a test then sets has no earlier `pending` state.
 */
export async function openMarkerViewer(
  page: Page,
  fixture: MarkerFixture,
  cross: boolean,
  selection: Record<string, unknown> = {},
  id = "one",
) {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    ({ cross, selection, id }) =>
      window.viewerHarness.start(id, {
        cross,
        defaultSelection: {
          screenPath: "home",
          viewport: "both",
          ...selection,
        },
      }),
    { cross, selection, id },
  );
  await page.waitForFunction(
    (id) => Boolean(window.viewerHarness.get(id).ref.current),
    id,
  );
  await expectShownFramesReady(page, id);
}

/**
 * Wait until no shown frame loads, then expect each one to be ready: a frame
 * that failed or that an earlier Mokly built never becomes ready.
 */
async function expectShownFramesReady(page: Page, id: string) {
  const settled = await page.waitForFunction((id) => {
    const frames = document.querySelectorAll<HTMLIFrameElement>(
      `#${id} iframe[data-mokly-frame-state]`,
    );
    const states = new Set(
      [...frames]
        .filter((frame) => frame.checkVisibility())
        .map((frame) => frame.dataset["moklyFrameState"]),
    );
    return states.size > 0 && !states.has("loading") && [...states];
  }, id);
  expect(await settled.jsonValue()).toEqual(["ready"]);
}

export async function setViewerMarkers(
  page: Page,
  markers: readonly { id: string; instance: InstanceRef }[],
  id = "one",
) {
  await page.evaluate(
    ({ markers, id }) => window.viewerHarness.get(id).setMarkers(markers),
    { markers, id },
  );
}

export async function expectMarkerState(
  page: Page,
  markerId: string,
  status: string,
  hostId = "one",
) {
  await expect
    .poll(async () => (await markerState(page, markerId, hostId))?.status)
    .toBe(status);
}

/** Wait until a marker is unavailable for one cause. */
export async function expectMarkerUnavailable(
  page: Page,
  markerId: string,
  cause: MarkerCause,
) {
  await expect
    .poll(() => markerState(page, markerId, "one"))
    .toEqual({ id: markerId, status: "unavailable", cause });
}

/** The last state that a host received for one marker. */
function markerState(page: Page, markerId: string, hostId: string) {
  return page.evaluate(
    ({ markerId, hostId }) => {
      const events = window.viewerHarness
        .get(hostId)
        .events.filter((event) => event.name === "markers");
      const states = events.at(-1)?.value as MarkerState[] | undefined;
      return states?.find((state) => state.id === markerId);
    },
    { markerId, hostId },
  );
}

/**
 * Expect the marker over the labelled button of a frame: the frame at
 * `frame` among the shown frames, or the frame that a selector names.
 */
export async function expectMarkerAligned(
  page: Page,
  markerId: string,
  frame: number | string,
  label: string,
) {
  const target =
    typeof frame === "number"
      ? page.locator("iframe[data-mokly-frame-state]").nth(frame)
      : page.locator(frame);
  await expect
    .poll(async () => {
      const marker = await page
        .locator(`[data-mokly-marker="${markerId}"]`)
        .boundingBox();
      const button = await target
        .contentFrame()
        .getByRole("button", { name: label, exact: true })
        .boundingBox();
      if (!marker || !button) return Number.POSITIVE_INFINITY;
      return Math.max(
        ...(["x", "y", "width", "height"] as const).map((key) =>
          Math.abs(marker[key] - button[key]),
        ),
      );
    })
    .toBeLessThan(2);
}
