/**
 * The live screens of canvas frames, under the live screens contract: a
 * frame of a live view on a canvas that runs live screens opens with the
 * adapter's live opening and starts once its session is ready and the
 * canvas shows it. Every other frame opens its static document. A change of
 * that choice loads the other document in a new element, and a frame whose
 * live screen did not start opens its static document until a retry.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter, FrameMount, MountedFrame } from "@mokly/frame";

import { CanvasFrameShownContext } from "../src/shell/canvas_frame_shown.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { useLiveScreenFailures } from "../src/shell/live_screen_frame.js";

import {
  canvasPlans,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { BUTTON } from "./canvas_frame_measure_fixture.js";
import { flush } from "./data_fakes.js";

const LIVE_SANDBOX = "allow-same-origin allow-scripts allow-forms";
const SCRIPT_SANDBOX = "allow-same-origin allow-scripts";

/** One mount of the fake adapter. */
interface LiveMount {
  /** Whether the element opened with the live opening. */
  live: boolean;
  measures: number;
  starts: number;
  view: FrameMount;
}

/**
 * A cross-origin adapter whose openings and mounts the test reads. Each
 * mount's `startLive` resolves, or rejects when `refuse` is set.
 */
function liveAdapter(refuse = false) {
  const mounts: LiveMount[] = [];
  const opened = new Map<string, boolean>();
  const adapter: FrameAdapter = {
    opening(url, _host, options) {
      const live = options?.live === true;
      const src = `${url.href}${url.hash ? "" : "#"}${mounts.length}`;
      opened.set(src, live);
      return { sandbox: live ? LIVE_SANDBOX : SCRIPT_SANDBOX, src };
    },
    async mount(frame, view) {
      const record: LiveMount = {
        live: opened.get(frame.getAttribute("src") ?? "") ?? false,
        measures: 0,
        starts: 0,
        view,
      };
      mounts.push(record);
      const mounted: MountedFrame = {
        contentBox: async () => {
          record.measures += 1;
          return BUTTON;
        },
        dispose: () => undefined,
        highlight: async () => undefined,
        listInstanceBoundaries: async () => [],
        scrollTo: async () => undefined,
        startLive: async () => {
          record.starts += 1;
          if (refuse) throw new Error("unavailable");
        },
        subscribe: () => () => undefined,
        updateUsage: async () => undefined,
      };
      return mounted;
    },
  };
  return { adapter, mounts };
}

/** The first plan of `path`, whose view carries the live marker. */
function livePlan(path: string): CanvasFramePlan {
  const [plan] = canvasPlans(path);
  assert.ok(plan?.view);
  return { ...plan, view: { ...plan.view, live: true } };
}

/** The failed frames and the retry of the shell, as the last render saw them. */
let failures: ReturnType<typeof useLiveScreenFailures> | undefined;

function Failures() {
  failures = useLiveScreenFailures();
  return null;
}

/** One frame of `plan` in a shell, on a canvas that runs live screens or not. */
function mountLive(
  adapter: FrameAdapter,
  plan: CanvasFramePlan,
  sizes: number[] = [],
  first = { live: true, shown: true },
) {
  const node = (live: boolean, shown: boolean) => (
    <CanvasFrameShownContext value={shown}>
      <Failures />
      <CanvasLiveFrame
        hasDarkFragments={false}
        liveScreens={live}
        onSize={(_key, size) => sizes.push(size.width)}
        plan={plan}
        size={DESKTOP_FRAME_SIZE}
      />
    </CanvasFrameShownContext>
  );
  const view = renderInShell(
    adapter,
    plan.entry.path,
    node(first.live, first.shown),
  );
  return {
    /** The sandbox of each element that is not a picture. */
    sandboxes: () =>
      [
        ...view.container.querySelectorAll<HTMLIFrameElement>(
          "iframe[data-workspace-frame]",
        ),
      ].map((frame) => frame.getAttribute("sandbox") ?? ""),
    rerender: async (live: boolean, shown = true) => {
      view.rerender(node(live, shown));
      await act(flush);
    },
    unmount: () => view.unmount(),
  };
}

/** Whether each mount opened live, and how often it started, in order. */
function starts(mounts: readonly LiveMount[]): string[] {
  return mounts.map(
    ({ live, starts }) => `${live ? "live" : "static"} ${starts}`,
  );
}

test("a live view's frame opens with the live sandbox and starts once when its session is ready and the canvas shows it", async (t) => {
  registerDom(t);
  const { adapter, mounts } = liveAdapter();
  const plan = livePlan("product/browse/home");
  const frame = mountLive(adapter, plan, [], { live: true, shown: false });
  try {
    await act(flush);
    assert.deepEqual(starts(mounts), ["live 0"]);
    await frame.rerender(true, true);
    await frame.rerender(true, true);
    assert.deepEqual(starts(mounts), ["live 1"]);
    // The same mount does not start again when the canvas shows it again.
    await frame.rerender(true, false);
    await frame.rerender(true, true);
    assert.deepEqual(starts(mounts), ["live 1"]);
    assert.deepEqual(frame.sandboxes(), [LIVE_SANDBOX]);
  } finally {
    frame.unmount();
  }
});

test("a frame on a canvas without live screens, and a frame of a view without the marker, open static", async (t) => {
  registerDom(t);
  const [unmarked] = canvasPlans("product/browse/home");
  assert.ok(unmarked);
  for (const [plan, live] of [
    [livePlan("product/browse/home"), false],
    [unmarked, true],
  ] as const) {
    const { adapter, mounts } = liveAdapter();
    const frame = mountLive(adapter, plan, [], { live, shown: true });
    try {
      await act(flush);
      assert.deepEqual(starts(mounts), ["static 0"]);
      assert.deepEqual(frame.sandboxes(), [SCRIPT_SANDBOX]);
    } finally {
      frame.unmount();
    }
  }
});

test("a change to a static canvas loads the static document in a new element, and a return starts a new live document", async (t) => {
  registerDom(t);
  const { adapter, mounts } = liveAdapter();
  const frame = mountLive(adapter, livePlan("product/browse/home"));
  try {
    await act(flush);
    await frame.rerender(false);
    assert.deepEqual(frame.sandboxes(), [SCRIPT_SANDBOX]);
    await frame.rerender(true);
    assert.deepEqual(starts(mounts), ["live 1", "static 0", "live 1"]);
    assert.deepEqual(frame.sandboxes(), [LIVE_SANDBOX]);
  } finally {
    frame.unmount();
  }
});

test("a live screen that does not start opens its static document, and a retry starts it again", async (t) => {
  registerDom(t);
  for (const refuse of [false, true]) {
    const { adapter, mounts } = liveAdapter(refuse);
    const frame = mountLive(adapter, livePlan("product/browse/home"));
    try {
      await act(flush);
      if (!refuse)
        act(() => mounts[0]!.view.onEvent?.({ type: "live", state: "failed" }));
      await act(flush);
      assert.deepEqual(starts(mounts), ["live 1", "static 0"], `${refuse}`);
      assert.equal(failures?.failed.length, 1);
      act(() => failures?.retry());
      await act(flush);
      assert.deepEqual(starts(mounts).slice(0, 3), [
        "live 1",
        "static 0",
        "live 1",
      ]);
    } finally {
      frame.unmount();
    }
  }
});

test("a component frame measures its live content once more after ready", async (t) => {
  registerDom(t);
  const { adapter, mounts } = liveAdapter();
  const sizes: number[] = [];
  const frame = mountLive(adapter, livePlan("components/action"), sizes);
  try {
    await act(flush);
    assert.deepEqual(
      mounts.map(({ measures }) => measures),
      [1],
    );
    act(() => mounts[0]!.view.onEvent?.({ type: "live", state: "ready" }));
    await act(flush);
    assert.deepEqual(
      mounts.map(({ measures }) => measures),
      [2],
    );
    assert.equal(sizes.length, 2);
  } finally {
    frame.unmount();
  }
});
