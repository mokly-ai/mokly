/**
 * The frame's Inspect state and the hold, under the canvas selection
 * contract: each mount's state follows whether the right panel shows
 * Inspect, and in Inspect a frame's page takes no input until its mount is
 * ready and the newest `inspect` call of that mount has applied the state.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";

import {
  canvasPlans,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush, type Deferred } from "./data_fakes.js";
import { deferred } from "./frame_inspection_fixture.js";

/** One `inspect` call of a mount, which the test settles. */
type InspectCall = Deferred<void> & { on: boolean };

/** One mount of the fake adapter: its `inspect` calls, and its settling. */
interface FakeMount {
  calls: InspectCall[];
  /** Send an event of the mount's document to the shell. */
  emit(event: FrameEvent): void;
  /** Settle the mount, which then becomes ready. */
  resolve(): void;
}

/**
 * An adapter whose mounts and `inspect` calls wait for the test. Without
 * `inspect`, a mount stands for a custom adapter or a page of an earlier
 * wire version.
 */
function inspectAdapter(withInspect = true) {
  const mounts: FakeMount[] = [];
  const adapter: FrameAdapter = {
    mount(_frame, view) {
      const calls: InspectCall[] = [];
      const pending = deferred<MountedFrame>();
      const mounted: MountedFrame = {
        dispose: () => undefined,
        highlight: async () => undefined,
        listInstanceBoundaries: async () => [],
        scrollTo: async () => undefined,
        subscribe: () => () => undefined,
        ...(withInspect
          ? {
              inspect: (on: boolean) => {
                const call = { ...deferred<void>(), on };
                calls.push(call);
                return call.promise;
              },
            }
          : {}),
      };
      mounts.push({
        calls,
        emit: (event) => view.onEvent?.(event),
        resolve: () => pending.resolve(mounted),
      });
      return pending.promise;
    },
  };
  return { adapter, mounts };
}

/** The frame registry of the shell, whose demand the right panel sets. */
let registry: ShellFrameRegistry | undefined;

/** The live frames of a screen, at a fragment when one is given. */
function Frames({
  fragment,
  plans,
}: {
  fragment?: string;
  plans: readonly CanvasFramePlan[];
}) {
  registry = useOptionalShellFrameRegistry();
  return plans.map((plan) => (
    <CanvasLiveFrame
      fragment={fragment}
      hasDarkFragments={false}
      key={plan.key}
      plan={plan}
      size={DESKTOP_FRAME_SIZE}
    />
  ));
}

/** The first two frames of the fixture's screen. */
function twoPlans(): CanvasFramePlan[] {
  return canvasPlans("product/browse/home").slice(0, 2);
}

/** Show Inspect in the right panel, or another tab, as the panel says it. */
async function showInspect(shown: boolean): Promise<void> {
  act(() => registry!.elements.setDemand({ inspect: shown }));
  await act(flush);
}

/** The state of each mount's `inspect` calls, in order. */
function callStates(mounts: readonly FakeMount[]): boolean[][] {
  return mounts.map((mount) => mount.calls.map((call) => call.on));
}

/**
 * Each frame's hold, in order: whether its document is inert, and whether
 * its box carries the mark that the canvas's gestures read.
 */
function holds(container: HTMLElement): string[] {
  return [
    ...container.querySelectorAll<HTMLIFrameElement>(
      "iframe[data-workspace-frame]",
    ),
  ].map(
    (frame) =>
      `${frame.hasAttribute("inert") ? "inert" : "live"} ${
        frame.closest("[data-canvas-held]") ? "marked" : "plain"
      }`,
  );
}

/** Settle a mount or a call, and let the shell render its outcome. */
async function settle(action: () => void): Promise<void> {
  act(action);
  await act(flush);
}

test("each mount's Inspect state turns on while Inspect shows and off while another tab shows", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts } = inspectAdapter();
  const view = renderInShell(
    adapter,
    plans[0]!.entry.path,
    <Frames plans={plans} />,
  );
  try {
    await act(flush);
    for (const mount of mounts) await settle(() => mount.resolve());
    // A mount starts with the state off, so another tab needs no call.
    assert.deepEqual(callStates(mounts), [[], []]);
    assert.deepEqual(holds(view.container), ["live plain", "live plain"]);
    // The hold starts as Inspect shows, before any call goes out.
    act(() => registry!.elements.setDemand({ inspect: true }));
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
    await act(flush);
    assert.deepEqual(callStates(mounts), [[true], [true]]);
    for (const mount of mounts) await settle(() => mount.calls[0]!.resolve());
    await showInspect(false);
    assert.deepEqual(callStates(mounts), [
      [true, false],
      [true, false],
    ]);
  } finally {
    view.unmount();
  }
});

test("in Inspect a frame's page takes input once its mount is ready and its call applied the state", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts } = inspectAdapter();
  const view = renderInShell(
    adapter,
    plans[0]!.entry.path,
    <Frames plans={plans} />,
  );
  try {
    await showInspect(true);
    // A loading frame takes no input in Inspect.
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
    for (const mount of mounts) await settle(() => mount.resolve());
    // The mounts are ready, and their calls have not applied yet.
    assert.deepEqual(callStates(mounts), [[true], [true]]);
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
    await settle(() => mounts[0]!.calls[0]!.resolve());
    // A call that rejects applied nothing, so its frame stays held.
    await settle(() => mounts[1]!.calls[0]!.reject(new Error("disposed")));
    assert.deepEqual(holds(view.container), ["live plain", "inert marked"]);
    // A frame whose mount failed has no ready mount any more.
    await settle(() => mounts[0]!.emit({ type: "error", code: "timeout" }));
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
  } finally {
    view.unmount();
  }
});

test("a replaced call that settles late does not release the hold", async (t) => {
  registerDom(t);
  const plans = twoPlans().slice(0, 1);
  const { adapter, mounts } = inspectAdapter();
  const view = renderInShell(
    adapter,
    plans[0]!.entry.path,
    <Frames plans={plans} />,
  );
  try {
    await showInspect(true);
    await settle(() => mounts[0]!.resolve());
    // Another tab has no hold, and a return to Inspect calls again.
    await showInspect(false);
    assert.deepEqual(holds(view.container), ["live plain"]);
    await showInspect(true);
    const [first, second, newest] = mounts[0]!.calls;
    assert.deepEqual(callStates(mounts), [[true, false, true]]);
    await settle(() => first!.resolve());
    await settle(() => second!.resolve());
    assert.deepEqual(holds(view.container), ["inert marked"]);
    await settle(() => newest!.resolve());
    assert.deepEqual(holds(view.container), ["live plain"]);
  } finally {
    view.unmount();
  }
});

test("a mount without inspect takes input when it is ready, and another tab holds only a loading frame", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts } = inspectAdapter(false);
  const view = renderInShell(
    adapter,
    plans[0]!.entry.path,
    <Frames plans={plans} />,
  );
  try {
    // A canvas frame's page takes no input in any tab while it loads.
    await act(flush);
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
    await showInspect(true);
    assert.deepEqual(holds(view.container), ["inert marked", "inert marked"]);
    await settle(() => mounts[0]!.resolve());
    assert.deepEqual(holds(view.container), ["live plain", "inert marked"]);
    await showInspect(false);
    assert.deepEqual(holds(view.container), ["live plain", "inert marked"]);
    await settle(() => mounts[1]!.resolve());
    assert.deepEqual(holds(view.container), ["live plain", "live plain"]);
  } finally {
    view.unmount();
  }
});

test("the hold starts again when a new mount replaces the frame's document", async (t) => {
  registerDom(t);
  const plans = twoPlans().slice(0, 1);
  const { adapter, mounts } = inspectAdapter();
  const view = renderInShell(
    adapter,
    plans[0]!.entry.path,
    <Frames plans={plans} />,
  );
  try {
    await showInspect(true);
    await settle(() => mounts[0]!.resolve());
    await settle(() => mounts[0]!.calls[0]!.resolve());
    assert.deepEqual(holds(view.container), ["live plain"]);
    // A new source mounts the same frame element again.
    view.rerender(<Frames fragment="next" plans={plans} />);
    await act(flush);
    assert.equal(mounts.length, 2);
    assert.deepEqual(holds(view.container), ["inert marked"]);
    await settle(() => mounts[1]!.resolve());
    assert.deepEqual(callStates(mounts), [[true], [true]]);
    await settle(() => mounts[1]!.calls[0]!.resolve());
    assert.deepEqual(holds(view.container), ["live plain"]);
  } finally {
    view.unmount();
  }
});
