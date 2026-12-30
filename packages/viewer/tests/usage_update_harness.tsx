/**
 * The production host bridge over the Desktop frame of the home screen, and
 * an optional Mobile frame, whose usage the test replaces. The frame hook
 * adopts each new usage through `adoptUsage`, which calls the mount's
 * `updateUsage` and keeps the page: a usage update. A host's new `index` or
 * `detail` remounts the viewer instead, so the harness renders the host
 * bridge without `MoklyViewer` and sets each usage itself. Each frame lists
 * its layers and can join an element pick.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import { useRef, useState, type RefObject } from "react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type {
  MoklyViewerHandle,
  MoklyViewerProps,
  PickEnd,
  ViewerError,
} from "../src/host/types.js";
import { FrameStageContext } from "../src/shell/frame_layout_context.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { ViewerHostBridge } from "../src/viewer/host_bridge.js";

import { ORIGIN, registerDom, renderInShell } from "./canvas_frame_fixture.js";
import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import {
  fixtureLayers,
  mainElement,
  screenPath,
  usage,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { RegistryHarnessFrame } from "./frame_registry_harness.js";
import { Root } from "./host_highlight_fixture.js";

/** The revision of the latest ready usage that `readyUpdate` built. */
let revision = 0;

/**
 * The ready usage of the next revision: the same targets, and a new prop
 * value at each call. The frame hook ignores a usage of equal value, so a
 * test must not send a usage equal to the frame's current usage, such as the
 * same built usage twice or a repeated status, because a wait for its effect
 * then hangs. Each call gives a new revision, so a ready update cannot repeat.
 */
export function readyUpdate(): CatalogueUsage {
  revision += 1;
  const next = structuredClone(usage) as CatalogueUsage;
  if (next.status !== "ready") throw new Error("Expected ready usage");
  const [action] = next.instances;
  assert.ok(action);
  action.props = { revision: ["string", String(revision)] };
  action.propsKey = `props:${revision}`;
  return next;
}

/**
 * A mount that records its frame calls in order: each list of its layers,
 * each instance mode, each element pick request, and each usage update.
 * `list` answers the list of each call, counted from 1, before the mount
 * gives the layers of the home screen, and `next` waits for the next record
 * of one of the named calls.
 */
export function recordingMount(
  list: (call: number) => Promise<void> = async () => {},
) {
  const calls: string[] = [];
  const waiting: { calls: readonly string[]; resolve(): void }[] = [];
  const record = (call: string) => {
    calls.push(call);
    for (const waiter of waiting.splice(0))
      if (waiter.calls.includes(call)) waiter.resolve();
      else waiting.push(waiter);
  };
  let lists = 0;
  const mounted = elementMount(async () => {
    record("list");
    await list(++lists);
    return fixtureLayers;
  });
  mounted.highlight = async (_keys, mode) => record(mode);
  mounted.pickElements = async (active) => record(`pick:${active}`);
  mounted.updateUsage = async () => record("update");
  const next = (...names: string[]) =>
    new Promise<void>((resolve) => waiting.push({ calls: names, resolve }));
  return { calls, mounted, next, record };
}

/** The viewport of a frame of the harness. */
type HarnessViewport = "desktop" | "mobile";

/** The optional Mobile frame: its mount. */
interface MobileFrame {
  mounted: MountedFrame;
}

/**
 * Render the bridge and the Desktop frame, which mounts `mounted`, and the
 * Mobile frame when `mobile` gives it.
 */
export async function usageUpdateHost(
  t: TestContext,
  mounted: MountedFrame,
  { mobile }: { mobile?: MobileFrame } = {},
) {
  // The shell unmounts before the DOM goes.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  shownFrames(t);
  const model = shellModelFixture(indexFixture());
  const home = model.screens.find(({ path }) => path === screenPath);
  const lightView = (viewport: HarnessViewport) =>
    home?.views.find(
      (candidate) =>
        candidate.viewport === viewport && candidate.colorScheme === "light",
    );
  const view = lightView("desktop");
  const mobileView = lightView("mobile");
  assert.ok(home && view && mobileView);
  const picks: ("start" | PickEnd)[] = [];
  const errors: ViewerError[] = [];
  const heard: (ViewerError["code"] | "start" | PickEnd)[] = [];
  const events = new Map<string, ((event: FrameEvent) => void) | undefined>();
  const adapter: FrameAdapter = {
    async mount(frame, options) {
      const viewport = frame.dataset["workspaceFrame"]!;
      events.set(viewport, options.onEvent);
      return viewport === "mobile" && mobile ? mobile.mounted : mounted;
    },
  };
  const handle: RefObject<MoklyViewerHandle | null> = { current: null };
  const controls: {
    setMobileMount?: (next: number) => void;
    setUsage?: (viewport: HarnessViewport, next: CatalogueUsage) => void;
  } = {};

  let registry: ShellFrameRegistry | undefined;

  function Runtime() {
    registry = useOptionalShellFrameRegistry();
    const root = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState<Record<HarnessViewport, CatalogueUsage>>(
      { desktop: usage, mobile: usage },
    );
    controls.setUsage = (viewport, next) =>
      setShown((current) => ({ ...current, [viewport]: next }));
    const [mobileMount, setMobileMount] = useState(1);
    controls.setMobileMount = setMobileMount;
    const callbacks = useRef<MoklyViewerProps>({
      baseUrl: ORIGIN,
      index: indexFixture(),
      detail: () => Promise.reject(new Error("The harness holds its usage.")),
      onError: (error) => {
        errors.push(error);
        heard.push(error.code);
      },
      onPickEnd: (end) => {
        picks.push(end);
        heard.push(end);
      },
      onPickStart: () => {
        picks.push("start");
        heard.push("start");
      },
    });
    const failureOwner = useRef({});
    const navigationEnd = useRef<(() => void) | undefined>(undefined);
    return (
      <div ref={root} tabIndex={-1}>
        <FrameStageContext value={stage}>
          <div ref={stage}>
            <RegistryHarnessFrame
              entry={home!}
              onEvent={() => undefined}
              usage={shown.desktop}
              view={view!}
            />
            {mobile && mobileMount ? (
              <RegistryHarnessFrame
                key={mobileMount}
                entry={home!}
                onEvent={() => undefined}
                usage={shown.mobile}
                view={mobileView!}
              />
            ) : null}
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
    <Root>
      <Runtime />
    </Root>,
  );
  unmount = shell.unmount;
  await act(flush);
  return {
    /** The `main` of the Desktop frame's document, session id 1. */
    element: mainElement("desktop"),
    /** The `main` of the Mobile frame's document, session id 1. */
    mobileElement: mainElement("mobile"),
    errors,
    registry: () => {
      assert.ok(registry);
      return registry;
    },
    unmount: () => unmount(),
    /** Mount the Mobile frame again as `next`, or remove it with 0. */
    mountMobile: (next: number) => {
      assert.ok(controls.setMobileMount);
      const setMobileMount = controls.setMobileMount;
      act(() => setMobileMount(next));
    },
    /** Each pick event and the code of each error, in one order. */
    heard,
    picks,
    handle: () => {
      assert.ok(handle.current);
      return handle.current;
    },
    /** Deliver an event of a frame, as its page sends it. */
    emit: (event: FrameEvent, viewport: HarnessViewport = "desktop") => {
      const receive = events.get(viewport);
      assert.ok(receive);
      act(() => receive(event));
    },
    /**
     * Give a frame new usage while its page stays: a usage update. The frame
     * hook ignores a usage of equal value, so a test must not send a usage
     * equal to the frame's current usage, such as the same built usage twice
     * or a repeated status, because a wait for its effect then hangs.
     */
    update: (next: CatalogueUsage, viewport: HarnessViewport = "desktop") => {
      assert.ok(controls.setUsage);
      const setUsage = controls.setUsage;
      act(() => setUsage(viewport, next));
    },
  };
}

/** The harness keeps its source, so an unmount ends a pick without an event. */
function sourceKept(): boolean {
  return false;
}

/** Each frame is drawn, so the pick and the layer lists see it shown. */
function shownFrames(t: TestContext): void {
  t.mock.method(HTMLIFrameElement.prototype, "getClientRects", () => ({
    length: 1,
    item: () => null,
  }));
}
