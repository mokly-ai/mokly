import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { createRef } from "react";

import type { EntryDetailV6 } from "@mokly/model";

import type {
  MarkerState,
  MoklyViewerHandle,
  MoklyViewerProps,
  SelectionProps,
  StagePointer,
  StageSelection,
  StageViewEvent,
  ViewerMarker,
  ViewerSelection,
} from "../src/index.js";
import { MoklyViewer } from "../src/index.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";

import { fakeAdapter, ORIGIN, registerDom } from "./canvas_frame_fixture.js";
import {
  detailFileFixture,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";

export const HOME = "product/browse/home";
export const DESKTOP = {
  screenPath: HOME,
  viewport: "desktop",
  colorScheme: "light",
} as const;
/** The names that each report of a view of Home gives. */
export const HOME_NAMES = { names: { screen: "Home" } } as const;

function manualFrames(t: TestContext) {
  const callbacks = new Map<number, FrameRequestCallback>();
  let next = 0;
  t.mock.method(
    globalThis,
    "requestAnimationFrame",
    (run: FrameRequestCallback) => {
      callbacks.set(++next, run);
      return next;
    },
  );
  t.mock.method(globalThis, "cancelAnimationFrame", (id: number) => {
    callbacks.delete(id);
  });
  return () => {
    const pending = [...callbacks.keys()];
    act(() => {
      for (const id of pending) {
        const run = callbacks.get(id);
        callbacks.delete(id);
        run?.(0);
      }
    });
  };
}

function manualStageResize() {
  const resizeObservers = new Map<ResizeObserver, ResizeObserverCallback>();
  const NativeObserver = ResizeObserver;
  globalThis.ResizeObserver = class extends NativeObserver {
    constructor(private readonly receive: ResizeObserverCallback) {
      super(receive);
    }

    override observe(element: Element, options?: ResizeObserverOptions) {
      if (element.classList.contains("mbk-canvas-stage"))
        resizeObservers.set(this, this.receive);
      else super.observe(element, options);
    }

    override disconnect() {
      resizeObservers.delete(this);
      super.disconnect();
    }
  };
  return {
    restore: () => {
      globalThis.ResizeObserver = NativeObserver;
    },
    measure: () =>
      act(() => {
        for (const [observer, receive] of resizeObservers)
          receive([], observer);
      }),
  };
}

/** The other readers that a host passes to the viewer. */
export type PresenceProps = Pick<
  MoklyViewerProps,
  "readers" | "remoteCursors" | "remoteSelections"
>;

/**
 * What a test adds to the viewer: other details of the entries, and the
 * host's markers, whose states the test then reads.
 */
export interface StageViewerExtras {
  detail?: (path: string) => EntryDetailV6;
  markers?: readonly ViewerMarker[];
}

export async function stageViewer(
  t: TestContext,
  path: string,
  controlled = false,
  compact = false,
  extras: StageViewerExtras = {},
) {
  let cleanup = () => {};
  t.after(() => cleanup());
  registerDom(t);
  const room = compact
    ? { width: 420, height: 800 }
    : { width: 1800, height: 1100 };
  // The viewer reads which part of a frame shows from the window's size and
  // the computed visibility, which this DOM leaves empty without a stylesheet.
  window.resizeTo(room.width, room.height);
  document.documentElement.style.visibility = "visible";
  if (compact) {
    const matchMedia = window.matchMedia.bind(window);
    t.mock.method(window, "matchMedia", (query: string) => {
      const list = matchMedia(query);
      if (query === NARROW_SHELL)
        Object.defineProperty(list, "matches", { value: true });
      return list;
    });
  }
  for (const [property, length] of [
    ["clientWidth", "width"],
    ["clientHeight", "height"],
  ] as const) {
    const original = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      property,
    );
    t.mock.getter(
      HTMLElement.prototype,
      property,
      function (this: HTMLElement) {
        return this.classList.contains("mbk-canvas-stage")
          ? room[length]
          : original?.get?.call(this);
      },
    );
  }
  const nextFrame = manualFrames(t);
  const resize = manualStageResize();
  cleanup = resize.restore;
  const { adapter, mounts } = fakeAdapter();
  const index = rawIndexFixture();
  const detail = (screenPath: string, snapshotId?: string) =>
    extras.detail && snapshotId === undefined
      ? extras.detail(screenPath)
      : detailFileFixture({
          path: screenPath,
          ...(snapshotId ? { snapshotId } : {}),
        });
  const markers: (readonly MarkerState[])[] = [];
  const handle = createRef<MoklyViewerHandle>();
  const pointers: (StagePointer | null)[] = [];
  const views: StageViewEvent[] = [];
  const selections: (StageSelection | null)[] = [];
  const proposals: ViewerSelection[] = [];
  const selection: ViewerSelection = {
    screenPath: path,
    viewport: "both",
    colorScheme: "light",
    view: "all",
    search: "",
    tags: [],
  };
  let presence: PresenceProps = {};
  const node = (props: SelectionProps) => (
    <MoklyViewer
      {...props}
      {...presence}
      baseUrl={ORIGIN}
      detail={detail}
      frameAdapter={adapter}
      index={index}
      {...(extras.markers
        ? {
            markers: extras.markers,
            onMarkerChange: (states: readonly MarkerState[]) =>
              markers.push(states),
          }
        : {})}
      onStagePointer={(pointer) => pointers.push(pointer)}
      onStageSelectionChange={(selected) => selections.push(selected)}
      onStageViewChange={(view) => views.push(view)}
      ref={handle}
    />
  );
  const controlledNode = (value: ViewerSelection) =>
    node({
      selection: value,
      onSelectionChange: (next) => proposals.push(next),
    });
  const viewer = render(
    controlled
      ? controlledNode(selection)
      : node({ defaultSelection: selection }),
  );
  cleanup = () => {
    viewer.unmount();
    resize.restore();
  };
  await act(flush);
  nextFrame();
  const canvas =
    viewer.container.querySelector<HTMLElement>("[data-mokly-stage]");
  assert.ok(canvas);
  return {
    canvas,
    handle,
    mounts,
    nextFrame,
    room,
    measureStage: resize.measure,
    /** Each list of marker states that the viewer reported. */
    markers,
    pointers,
    /** Pass other readers to the uncontrolled viewer. */
    present: (next: PresenceProps) => {
      presence = next;
      act(() => viewer.rerender(node({ defaultSelection: selection })));
    },
    proposals,
    selection,
    selections,
    update: (value: ViewerSelection) => viewer.rerender(controlledNode(value)),
    viewer,
    views,
  };
}
