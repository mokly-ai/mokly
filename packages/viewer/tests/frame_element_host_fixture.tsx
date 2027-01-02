import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";

import type {
  Box,
  ElementLayers,
  FrameAdapter,
  FrameEvent,
  MountedFrame,
} from "@mokly/frame";

import type { StageViewEvent } from "../src/host/presence.js";
import type {
  ElementRef,
  InstanceEvent,
  InstanceRef,
  MarkerState,
  MoklyViewerHandle,
  PickEnd,
  ViewerError,
  ViewerMarker,
  ViewerSelection,
} from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { ORIGIN, readerEvents, registerDom } from "./canvas_frame_fixture.js";
import {
  decodedDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { checkedIndex, INDEX_URL } from "./checked_index_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import { entryInstanceKey, expectedPropsKey } from "./expected_keys.js";
import { elementMount, layers, readyUsage } from "./frame_elements_fixture.js";

export { EMPTY, INSTALLED_DEPLOYMENT } from "./checked_index_fixture.js";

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

/**
 * The layers that match `usage`: one `main` with the session id 1 in the
 * Action's region, whose `class` names `action` first.
 */
export const fixtureLayers: ElementLayers = {
  layers: [
    { ...layers.layers[0]!, region: "r-0", className: "  action secondary" },
  ],
  places: [],
};

/** A mount whose layer lists answer `list`, the layers of `usage` unless given. */
export function hostMount(list: ElementLayers = fixtureLayers) {
  return elementMount(async () => list);
}

/**
 * The description of the `main` of `fixtureLayers` in the home screen's
 * light view of `viewport`: the only top element of the Action's region.
 */
export function mainElement(viewport: "desktop" | "mobile"): ElementRef {
  return {
    screenPath,
    viewport,
    colorScheme: "light",
    owner: { kind: "instance", key: component.key, copy: 0 },
    path: [0],
    tag: "main",
    id: null,
    className: "  action secondary",
    text: 2166136261,
  };
}

/**
 * A viewer of the home screen whose frames mount through the test's mounts.
 * `page` gives the screen's usage and the layers that each default mount
 * lists, and `tab` the tab that the right panel shows.
 */
export async function elementHost(
  t: TestContext,
  {
    page = { usage, list: fixtureLayers },
    mounted = hostMount(page.list),
    mobileMounted = hostMount(page.list),
    loadFailure,
    tab = "Browse",
    viewport = "desktop",
    onSelectionChange,
    onStageViewChange,
    detailGate,
    checked = false,
  }: {
    page?: { usage: MountedUsage; list: ElementLayers };
    mounted?: MountedFrame;
    mobileMounted?: MountedFrame;
    /** The error that each mount of the desktop frame rejects with. */
    loadFailure?: Error;
    tab?: "Browse" | "Inspect";
    viewport?: "desktop" | "both";
    onSelectionChange?: (selection: ViewerSelection) => void;
    onStageViewChange?: (event: StageViewEvent) => void;
    /** Holds each detail until it settles. */
    detailGate?: Promise<void>;
    /**
     * Load the index from a URL, so the viewer checks the deployment before
     * a screen loads a family file that arrived with another entry. The
     * test answers each check through `checks`. The home screen's Empty
     * variant then holds the home screen's usage too.
     */
    checked?: boolean;
  } = {},
) {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  fakeLayout(t);
  let index = rawIndexFixture();
  const decoded = decodedDetailFixtures();
  for (const path of checked
    ? [screenPath, `${screenPath}/empty`]
    : [screenPath]) {
    const entry = decoded.current[path]!;
    entry.views = entry.views.map((view) => ({ ...view, usage: page.usage }));
  }
  const checks = checked ? checkedIndex(t, index) : [];
  // The family files of the edited details, by parent path.
  const details = new Map(
    fixtureDetailFiles(index, decoded)
      .filter(([request]) => request.snapshotId === undefined)
      .map(([request, file]) => [request.path, file]),
  );
  const instance: InstanceRef = {
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
    key: component.key,
  };
  const element = mainElement("desktop");
  const mobileElement = mainElement("mobile");
  const mounts = new Map<string, (event: FrameEvent) => void>();
  const adapter: FrameAdapter = {
    async mount(frame, options) {
      const axis = frame.dataset["workspaceFrame"]!;
      mounts.set(axis, readerEvents(frame, options));
      if (loadFailure && axis === "desktop") throw loadFailure;
      return axis === "desktop" ? mounted : mobileMounted;
    },
  };
  const errors: ViewerError[] = [];
  const hovered: InstanceEvent[] = [];
  const clicked: InstanceEvent[] = [];
  const picks: ("start" | PickEnd)[] = [];
  const markerStates: (readonly MarkerState[])[] = [];
  const ref = createRef<MoklyViewerHandle>();
  const detail = (path: string) =>
    detailGate ? detailGate.then(() => details.get(path)!) : details.get(path)!;
  const viewer = (markers?: readonly ViewerMarker[], listens = false) => (
    <MoklyViewer
      {...(checked ? { index: INDEX_URL } : { baseUrl: ORIGIN, index })}
      defaultSelection={{ screenPath, viewport: "mobile" }}
      detail={detail}
      frameAdapter={adapter}
      onError={(error) => errors.push(error)}
      onMarkerChange={(states) => markerStates.push(states)}
      onPickEnd={(end) => picks.push(end)}
      onPickStart={() => picks.push("start")}
      ref={ref}
      {...(onSelectionChange ? { onSelectionChange } : {})}
      {...(onStageViewChange ? { onStageViewChange } : {})}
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
  // A checked viewer reads its index first.
  if (checked) await rendered.findByRole("tab", { name: "Browse" });
  act(() => ref.current?.select({ viewport }));
  await act(flush);
  if (tab === "Inspect") {
    // Inspect lists the layers of each frame that shows when the tab opens.
    fireEvent.click(rendered.getByRole("tab", { name: "Inspect" }));
    await act(flush);
  }
  assert.equal(
    rendered.getByRole("tab", { name: tab }).getAttribute("aria-selected"),
    "true",
  );
  return {
    checks,
    clicked,
    element,
    mobileElement,
    errors,
    hovered,
    instance,
    markerStates,
    picks,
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
    /** Give the viewer a new `index` object of the same catalogue. */
    changeSource: () => {
      index = structuredClone(index);
      rendered.rerender(viewer());
    },
  };
}

export const visibleBox: Box = { x: 20, y: 30, width: 40, height: 20 };

/**
 * Lay out every element 320 by 240 pixels, and each highlight label 19px
 * high, as the package's stylesheet draws a label, because the label rule
 * places a label by its drawn height.
 */
export function fakeLayout(t: TestContext): void {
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
