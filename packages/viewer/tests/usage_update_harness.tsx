/**
 * The production host bridge over one desktop frame of the home screen whose
 * usage the test replaces. The frame hook adopts each new usage through
 * `adoptUsage`, which calls the mount's `updateUsage` and keeps the page, as
 * a host's newer detail does. The frame reads the element map of its
 * document through the shell's read environment.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import { useRef, useState, type RefObject } from "react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type {
  ElementRef,
  MoklyViewerHandle,
  MoklyViewerProps,
  PickEnd,
  ViewerError,
} from "../src/host/types.js";
import type { ComparisonEnvironment } from "../src/shell/comparison_context.js";
import { FrameStageContext } from "../src/shell/frame_layout_context.js";
import { ViewerHostBridge } from "../src/viewer/host_bridge.js";

import { ORIGIN, registerDom, renderInShell } from "./canvas_frame_fixture.js";
import { indexFixture, shellModelFixture } from "./catalogue_v10_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureMap, screenPath, usage } from "./frame_element_host_fixture.js";
import { atMapUrl } from "./frame_elements_fixture.js";
import { RegistryHarnessFrame } from "./frame_registry_harness.js";

/** The usage of the next revision: the same targets, a new prop value. */
export function readyUpdate(revision: number): CatalogueUsage {
  const next = structuredClone(usage) as CatalogueUsage;
  if (next.status !== "ready") throw new Error("Expected ready usage");
  const [action] = next.instances;
  assert.ok(action);
  action.props = { revision: ["string", String(revision)] };
  action.propsKey = `props:${revision}`;
  return next;
}

/** Render the bridge and the frame, which mounts `mounted`. */
export async function usageUpdateHost(t: TestContext, mounted: MountedFrame) {
  // The shell unmounts before the DOM goes.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  shownFrames(t);
  const model = shellModelFixture(indexFixture());
  const home = model.screens.find(({ path }) => path === screenPath);
  const view = home?.views.find(
    (candidate) =>
      candidate.viewport === "desktop" && candidate.colorScheme === "light",
  );
  assert.ok(home && view);
  const element: ElementRef = {
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
    documentKey: view.documentKey,
    element: 0,
  };
  const identity = { kind: "document", documentKey: view.documentKey } as const;
  const picks: ("start" | PickEnd)[] = [];
  const errors: ViewerError[] = [];
  const events: { onEvent?: ((event: FrameEvent) => void) | undefined } = {};
  const adapter: FrameAdapter = {
    async mount(_frame, options) {
      events.onEvent = options.onEvent;
      return mounted;
    },
  };
  const environment: ComparisonEnvironment = {
    baseUrl: ORIGIN,
    delivery: () => ({ kind: "pinned", comparisonUrl: null }),
    fetch: async (input) => atMapUrl(String(input), fixtureMap),
  };
  const handle: RefObject<MoklyViewerHandle | null> = { current: null };
  const controls: { setUsage?: (next: CatalogueUsage) => void } = {};

  function Runtime() {
    const root = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState<CatalogueUsage>(usage);
    controls.setUsage = setShown;
    const callbacks = useRef<MoklyViewerProps>({
      baseUrl: ORIGIN,
      index: indexFixture(),
      detail: () => Promise.reject(new Error("The harness holds its usage.")),
      onError: (error) => errors.push(error),
      onPickEnd: (end) => picks.push(end),
      onPickStart: () => picks.push("start"),
    });
    const failureOwner = useRef({});
    const navigationEnd = useRef<(() => void) | undefined>(undefined);
    return (
      <div ref={root} tabIndex={-1}>
        <FrameStageContext value={stage}>
          <div ref={stage}>
            <RegistryHarnessFrame
              elementMapIdentity={identity}
              entry={home!}
              onEvent={() => undefined}
              usage={shown}
              view={view!}
            />
          </div>
        </FrameStageContext>
        <ViewerHostBridge
          callbacks={callbacks}
          failureOwner={failureOwner.current}
          handleRef={handle}
          navigationEnd={navigationEnd}
          replaced={sourceKept}
          root={root}
        />
      </div>
    );
  }

  const shell = renderInShell(
    adapter,
    screenPath,
    <Runtime />,
    "",
    environment,
  );
  unmount = shell.unmount;
  await act(flush);
  return {
    element,
    errors,
    picks,
    handle: () => {
      assert.ok(handle.current);
      return handle.current;
    },
    /** Deliver an event of the frame, as its page sends it. */
    emit: (event: FrameEvent) => {
      assert.ok(events.onEvent);
      const receive = events.onEvent;
      act(() => receive(event));
    },
    /** Give the frame new usage, as a host's newer detail does. */
    update: (next: CatalogueUsage) => {
      assert.ok(controls.setUsage);
      const setUsage = controls.setUsage;
      act(() => setUsage(next));
    },
  };
}

/** The harness keeps its source, so an unmount ends a pick without an event. */
function sourceKept(): boolean {
  return false;
}

/** Each frame is drawn, so the pick and the map reads see it shown. */
function shownFrames(t: TestContext): void {
  t.mock.method(HTMLIFrameElement.prototype, "getClientRects", () => ({
    length: 1,
    item: () => null,
  }));
}
