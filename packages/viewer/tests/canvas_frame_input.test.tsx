import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";
import type { ReactNode } from "react";

import type { FrameEvent } from "@mokly/frame";
import { wheelZoom, type CanvasStageHandle } from "@mokly/ui/canvas-stage";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { CanvasReadingStage } from "../src/shell/canvas_reading.js";
import {
  CanvasControlContext,
  type CanvasControl,
} from "../src/shell/canvas_stage.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import {
  useDocumentFrame,
  type DocumentEntry,
} from "../src/shell/document_stage_frame.js";
import { useShellKeyAction } from "../src/shell/shell_key_bindings.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { shellModelFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";

/**
 * The canvas input of one document, the keys of the shell that it forwards,
 * and an event that no canvas reads.
 */
const EVENTS: readonly FrameEvent[] = [
  { type: "canvas-wheel", deltaY: -40, deltaMode: 0, x: 10, y: 20 },
  { type: "canvas-pinch", scale: 1.5, x: 10, y: 20 },
  { type: "canvas-key", key: "fit" },
  { type: "canvas-key", key: "escape" },
  { type: "canvas-key", key: "search" },
  { type: "hover", key: null, boxes: [] },
];

/** A document entry of the fixture catalogue. */
function documentEntry(path: string): DocumentEntry {
  const entry = createCatalogue(shellModelFixture()).byPath.get(path);
  assert.ok(entry?.kind === "page" || entry?.kind === "document", path);
  return entry;
}

/**
 * A document's frame outside a canvas: the frame hook without a canvas
 * input listener, as no canvas holds the frame.
 */
function PlainDocumentFrame({ entry }: { entry: DocumentEntry }) {
  const frame = useDocumentFrame(entry, "light", undefined, undefined);
  return frame.source ? (
    <PreviewIframe
      key={frame.generation}
      ref={frame.frameRef}
      src={frame.initialSource}
      title={entry.title}
    />
  ) : null;
}

/** A canvas whose handle records what the frames ask of it. */
function recordingControl(): { calls: unknown[][]; control: CanvasControl } {
  const calls: unknown[][] = [];
  const handle: CanvasStageHandle = {
    fit: () => calls.push(["fit"]),
    holdHand: () => {
      calls.push(["holdHand"]);
      return false;
    },
    releaseHand: () => calls.push(["releaseHand"]),
    panBy: (dx, dy) => calls.push(["panBy", dx, dy]),
    run: (command) => calls.push(["run", command]),
    zoomAt: (factor, x, y) => calls.push(["zoomAt", factor, x, y]),
    zoomBy: (factor) => calls.push(["zoomBy", factor]),
    zoomIn: () => calls.push(["zoomIn"]),
    zoomOut: () => calls.push(["zoomOut"]),
    zoomTo: (zoom) => calls.push(["zoomTo", zoom]),
    zoomToBox: (box) => calls.push(["zoomToBox", box]),
  };
  return {
    calls,
    control: {
      canvas: { current: null },
      handle: { current: handle },
    },
  };
}

function ShellKeyActions({
  calls,
  children,
}: {
  calls: unknown[][];
  children: ReactNode;
}) {
  useShellKeyAction("endHighlight", (target) => {
    calls.push(["escape", target]);
    return true;
  });
  useShellKeyAction("search", () => {
    calls.push(["search"]);
    return true;
  });
  return children;
}

test("a screen or component frame asks for canvas input, hands its wheel, pinch and zoom keys to the canvas, and sends the shell's keys from the frame", async (t) => {
  registerDom(t);
  const [desktop] = canvasPlans("product/browse/home");
  const [component] = canvasPlans("components/action");
  for (const plan of [desktop, component]) {
    assert.ok(plan);
    const { adapter, mounts } = fakeAdapter();
    const { calls, control } = recordingControl();
    const keys: unknown[][] = [];
    const frame = renderInShell(
      adapter,
      plan.entry.path,
      <ShellKeyActions calls={keys}>
        <CanvasControlContext value={control}>
          <CanvasLiveFrame
            hasDarkFragments={false}
            plan={plan}
            size={DESKTOP_FRAME_SIZE}
          />
        </CanvasControlContext>
      </ShellKeyActions>,
    );
    try {
      await act(flush);
      assert.equal(mounts.length, 1, plan.key);
      assert.equal(mounts[0]!.canvasInput, true, plan.key);
      const element = frame.container.querySelector("iframe");
      assert.ok(element, plan.key);
      act(() => EVENTS.forEach((event) => mounts[0]!.onEvent!(event)));
      // The frame is known, so the wheel and the pinch zoom about their
      // point in it: happy-dom lays the frame out at the page's top left.
      assert.deepEqual(calls, [
        ["zoomAt", wheelZoom(1, -40), 10, 20],
        ["zoomAt", 1.5, 10, 20],
        ["run", "fit"],
      ]);
      assert.deepEqual(keys, [["escape", element], ["search"]], plan.key);
    } finally {
      frame.unmount();
    }
  }
});

test("a reading frame asks for canvas input, and a frame outside the canvas does not", async (t) => {
  registerDom(t);
  const entry = documentEntry("guide");
  const catalogue = createCatalogue(shellModelFixture());
  for (const [node, canvasInput] of [
    [<CanvasReadingStage catalogue={catalogue} entry={entry} />, true],
    [<PlainDocumentFrame entry={entry} />, undefined],
  ] as const) {
    const { adapter, mounts } = fakeAdapter();
    const frame = renderInShell(adapter, entry.path, node);
    try {
      await act(flush);
      assert.equal(mounts.length, 1);
      assert.equal(mounts[0]!.canvasInput, canvasInput);
    } finally {
      frame.unmount();
    }
  }
});

test("a live frame's glow follows its document's keyboard focus and ends with its mount", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light && dark?.preview);
  const { adapter, mounts } = fakeAdapter();
  const node = (plan: CanvasFramePlan) => (
    <CanvasLiveFrame
      hasDarkFragments={false}
      plan={plan}
      size={DESKTOP_FRAME_SIZE}
    />
  );
  const frame = renderInShell(adapter, light.entry.path, node(light));
  const glowing = () =>
    frame.container.querySelector("figure")?.hasAttribute("data-focus-visible");
  const emit = (event: FrameEvent) => act(() => mounts.at(-1)!.onEvent!(event));
  try {
    await act(flush);
    emit({ type: "canvas-focus", visible: true });
    assert.equal(glowing(), true);
    // Focus from the pointer shows no glow.
    emit({ type: "canvas-focus", visible: false });
    assert.equal(glowing(), false);
    emit({ type: "canvas-focus", visible: true });
    emit({ type: "canvas-blur" });
    assert.equal(glowing(), false);
    // The mount of another document ends the glow of the one before.
    emit({ type: "canvas-focus", visible: true });
    frame.rerender(node({ ...light, preview: dark.preview }));
    await act(flush);
    assert.equal(mounts.length, 2);
    assert.equal(glowing(), false);
  } finally {
    frame.unmount();
  }
});
