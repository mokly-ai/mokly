import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";

import type { Box, FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { ElementMapV1 } from "@mokly/model";

import { elementMapPath } from "../src/catalogue/delivery_paths.js";
import type {
  ElementRef,
  InstanceEvent,
  InstanceRef,
  MarkerState,
  MoklyViewerHandle,
  PickEnd,
  ViewerError,
  ViewerMarker,
  ViewerTransport,
} from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { ORIGIN, registerDom } from "./canvas_frame_fixture.js";
import {
  decodedDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import { entryInstanceKey, expectedPropsKey } from "./expected_keys.js";
import {
  atMapUrl,
  elementMount,
  map,
  readyUsage,
} from "./frame_elements_fixture.js";

export const screenPath = "product/browse/home";
const component = {
  componentId: "components/action",
  id: "action",
  // The keys that the viewer computes when it reads the family file.
  key: entryInstanceKey("action"),
  order: 0,
  owner: { kind: "entry" },
  props: {},
  propsKey: expectedPropsKey([]),
} as const;
/** The home screen's ready usage: one Action instance with one range. */
export const usage = {
  ...readyUsage,
  instances: [component],
  ranges: [
    { id: "r-0", target: { kind: "instance", instanceKey: component.key } },
  ],
} satisfies MountedUsage;
type MountedUsage = Extract<
  Parameters<FrameAdapter["mount"]>[1]["usage"],
  { status: "ready" }
>;

/** The element map that matches `usage`: `main`, and its Action region. */
export const fixtureMap: ElementMapV1 = {
  ...map,
  strings: ["main", "  action secondary"],
  regions: [["instance", component.key, null]],
  rows: [[0, 0, null, 0, null, 1, null, 2166136261]],
};

/**
 * A viewer of the home screen whose frames mount through the test's mounts.
 * `page` gives the screen's usage and map, and `tab` the tab that the
 * right panel shows.
 */
export async function elementHost(
  t: TestContext,
  {
    mapStatus = 200,
    mounted = elementMount(),
    mobileMounted = elementMount(),
    page = { usage, map: fixtureMap },
    tab = "Changes",
    viewport = "desktop",
  }: {
    mapStatus?: number;
    mounted?: MountedFrame;
    mobileMounted?: MountedFrame;
    page?: { usage: MountedUsage; map: ElementMapV1 };
    tab?: "Changes" | "Inspect";
    viewport?: "desktop" | "both";
  } = {},
) {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  fakeLayout(t);
  const index = rawIndexFixture();
  const decoded = decodedDetailFixtures();
  const home = decoded.current[screenPath]!;
  home.views = home.views.map((view) => ({ ...view, usage: page.usage }));
  // The family files of the edited details, by parent path.
  const details = new Map(
    fixtureDetailFiles(index, decoded)
      .filter(([request]) => request.snapshotId === undefined)
      .map(([request, file]) => [request.path, file]),
  );
  const view = home.views.find(({ viewport }) => viewport === "desktop")!;
  const mobileView = home.views.find(({ viewport }) => viewport === "mobile")!;
  const instance: InstanceRef = {
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
    key: component.key,
  };
  const element: ElementRef = {
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
    documentKey: view.documentKey,
    element: 0,
  };
  const mobileElement: ElementRef = {
    ...element,
    viewport: "mobile",
    documentKey: mobileView.documentKey,
  };
  const mounts = new Map<string, (event: FrameEvent) => void>();
  const adapter: FrameAdapter = {
    async mount(frame, options) {
      const axis = frame.dataset["workspaceFrame"]!;
      mounts.set(axis, options.onEvent!);
      return axis === "desktop" ? mounted : mobileMounted;
    },
  };
  const errors: ViewerError[] = [];
  const reads: string[] = [];
  const transport: ViewerTransport = async ({ url }) => {
    reads.push(url.pathname);
    return atMapUrl(url.href, page.map, mapStatus);
  };
  const hovered: InstanceEvent[] = [];
  const clicked: InstanceEvent[] = [];
  const picks: ("start" | PickEnd)[] = [];
  const markerStates: (readonly MarkerState[])[] = [];
  const ref = createRef<MoklyViewerHandle>();
  const detail = (path: string) => details.get(path)!;
  const viewer = (markers?: readonly ViewerMarker[], listens = false) => (
    <MoklyViewer
      baseUrl={ORIGIN}
      defaultSelection={{ screenPath, viewport: "mobile" }}
      detail={detail}
      frameAdapter={adapter}
      index={index}
      onError={(error) => errors.push(error)}
      onMarkerChange={(states) => markerStates.push(states)}
      onPickEnd={(end) => picks.push(end)}
      onPickStart={() => picks.push("start")}
      ref={ref}
      transport={transport}
      {...(markers ? { markers } : {})}
      {...(listens
        ? {
            onInstanceHover: (event: InstanceEvent) => hovered.push(event),
            onInstanceClick: (event: InstanceEvent) => clicked.push(event),
          }
        : {})}
    />
  );
  const rendered = render(viewer());
  unmount = rendered.unmount;
  await act(flush);
  fireEvent.click(rendered.getByRole("tab", { name: "Changes" }));
  act(() => ref.current?.select({ viewport }));
  await act(flush);
  if (tab === "Inspect") {
    // Inspect reads the map of each frame that shows when the tab opens.
    fireEvent.click(rendered.getByRole("tab", { name: "Inspect" }));
    await act(flush);
  }
  assert.equal(
    rendered.getByRole("tab", { name: tab }).getAttribute("aria-selected"),
    "true",
  );
  return {
    clicked,
    element,
    mobileElement,
    errors,
    hovered,
    instance,
    markerStates,
    picks,
    reads,
    mapPath: `/${elementMapPath(view.documentKey)}`,
    rendered,
    handle: () => {
      assert.ok(ref.current);
      return ref.current;
    },
    emit: (event: FrameEvent, viewport = "desktop") => {
      const listener = mounts.get(viewport);
      assert.ok(listener);
      act(() => listener(event));
    },
    update: (markers?: readonly ViewerMarker[], listens = false) =>
      rendered.rerender(viewer(markers, listens)),
  };
}

export const visibleBox: Box = { x: 20, y: 30, width: 40, height: 20 };

/**
 * Lay out every element 320 by 240 pixels, and each highlight label 19px
 * high, as the package's stylesheet draws a label, because the label rule
 * places a label by its drawn height.
 */
function fakeLayout(t: TestContext): void {
  const rect = new DOMRect(0, 0, 320, 240);
  const label = new DOMRect(0, 0, 320, 19);
  document.documentElement.style.visibility = "visible";
  t.mock.method(
    HTMLElement.prototype,
    "getBoundingClientRect",
    function (this: HTMLElement) {
      return this.classList.contains("mbk-highlight-label") ? label : rect;
    },
  );
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => 320);
  t.mock.getter(HTMLElement.prototype, "clientHeight", () => 240);
  t.mock.method(
    HTMLIFrameElement.prototype,
    "getClientRects",
    function (this: HTMLIFrameElement) {
      return { length: this.closest("[hidden]") ? 0 : 1, item: () => null };
    },
  );
  t.mock.getter(HTMLIFrameElement.prototype, "offsetWidth", () => 320);
  t.mock.getter(HTMLIFrameElement.prototype, "offsetHeight", () => 240);
}
