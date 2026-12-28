/**
 * The harness of the sheet pan's hook tests: a phone shell with a mounted
 * frame, the parts that the pan measures, a recording canvas handle, and a
 * pan request that waits for a page scroll that the test releases.
 */

import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { act } from "@testing-library/react";
import { useLayoutEffect, type ReactNode } from "react";

import type { Box } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";
import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";
import { selectionDepth } from "../src/shell/highlight_focus.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";
import {
  useShellRoot,
  useShownCanvas,
  type ShellElements,
} from "../src/shell/root_context.js";
import { useShellStore, type ShellStore } from "../src/shell/store_context.js";
import { useSheetPan, type SheetPan } from "../src/shell/use_sheet_pan.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

const PATH = "components/action";

/** A saved variant of the set, which a link in the panel opens. */
export const VARIANT = "components/action/default";

/**
 * The boxes of the parts that the pan measures, at 390 x 844: the entry
 * bar ends at y 100, the compact sheet starts at y 334.5, and the selection
 * spans y 385.5 to 488.5, so the least pan moves the canvas up 162px.
 */
const BOXES: Record<string, { top: number; bottom: number }> = {
  bar: { top: 48, bottom: 100 },
  panel: { top: 334.5, bottom: 844 },
  selection: { top: 385.5, bottom: 488.5 },
};

/** What the test reads of the shell, and the handle's pan calls. */
interface Probe {
  elements?: ShellElements | undefined;
  /** The selection that the shown route names. */
  named?: CanvasSelected;
  pans: unknown[][];
  pan?: SheetPan;
  registry?: ShellFrameRegistry | undefined;
  store?: ShellStore;
}

/** A layout that the test narrows and widens, which `useCanvasLayout` reads. */
function phoneLayout(t: TestContext) {
  const layout = { narrow: true, listeners: new Set<() => void>() };
  t.mock.method(window, "matchMedia", (query: string) => ({
    get matches() {
      return query === NARROW_SHELL && layout.narrow;
    },
    addEventListener: (_type: string, listener: () => void) =>
      layout.listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      layout.listeners.delete(listener),
  }));
  const boxes = { ...BOXES };
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const label = this.hasAttribute("data-mokly-label-key") && "label";
      const box = boxes[label || (this.getAttribute("data-part") ?? "")];
      const top = box?.top ?? 0;
      const height = box ? box.bottom - box.top : 0;
      return {
        top,
        bottom: top + height,
        height,
        left: 0,
        right: 390,
        width: box ? 390 : 0,
        x: 0,
        y: top,
      };
    },
  );
  // The animation frames run when the test says so.
  const frames: FrameRequestCallback[] = [];
  t.mock.method(window, "requestAnimationFrame", (run: FrameRequestCallback) =>
    frames.push(run),
  );
  t.mock.method(window, "cancelAnimationFrame", () => undefined);
  return {
    /** Draw the highlight label at a place, which it has none of before. */
    placeLabel: (place: { top: number; bottom: number }) => {
      boxes.label = place;
    },
    runFrames: () => act(() => frames.splice(0).forEach((run) => run(0))),
    narrow: (narrow: boolean) =>
      act(() => {
        layout.narrow = narrow;
        layout.listeners.forEach((listener) => listener());
      }),
  };
}

/** The workspace's pan, with a canvas handle that records each pan. */
function Pan({
  box,
  owner,
  probe,
  selected,
}: {
  /** The drawn box of a selected instance. */
  box?: Box | undefined;
  owner: string;
  probe: Probe;
  selected?: CanvasSelected | undefined;
}) {
  const show = useShownCanvas()?.show;
  useLayoutEffect(() => {
    const handle = { panBy: (...call: unknown[]) => probe.pans.push(call) };
    return show?.(handle as unknown as CanvasStageHandle);
  }, [probe, show]);
  probe.store = useShellStore();
  probe.registry = useOptionalShellFrameRegistry();
  probe.elements = useShellRoot()?.elements;
  probe.pan = useSheetPan(selected, box, () => probe.named, owner);
  return (
    <LabelLayer
      depth={selected && selectionDepth(selected)}
      ref={probe.elements?.labelLayer}
    >
      <HighlightLabel labelKey="label" left={0} text="Action" top={0} />
    </LabelLayer>
  );
}

/** The shell root with a mounted frame and the parts that the pan measures. */
function Root({
  children,
  plan,
}: {
  children: ReactNode;
  plan: CanvasFramePlan;
}) {
  const root = useShellRoot();
  const elements = root?.elements;
  return (
    <div ref={root?.ref}>
      <CanvasLiveFrame
        hasDarkFragments={false}
        plan={plan}
        size={DESKTOP_FRAME_SIZE}
      />
      <section
        data-part="panel"
        ref={(panel) => {
          // The sheet's top at its compact height is its own top here.
          if (panel)
            Object.defineProperty(panel, "offsetParent", { value: null });
          if (elements) elements.panel.current = panel;
        }}
      >
        <button type="button">In the sheet</button>
        <a href={`/view/${VARIANT}/`}>The Default variant</a>
      </section>
      <div data-part="bar" ref={elements?.entryBar} />
      <div data-part="selection" ref={elements?.selection} />
      <button type="button">On the canvas</button>
      {children}
    </div>
  );
}

/**
 * A phone shell with the panel sheet open over a selected frame, and a pan
 * request that waits for a page scroll that the test releases.
 */
async function waitingPan(t: TestContext, usage?: CatalogueUsage) {
  registerDom(t);
  const layout = phoneLayout(t);
  const [plan] = canvasPlans(PATH);
  assert.ok(plan?.view);
  if (usage) {
    // The frame then shows the saved view, not a generated one.
    delete plan.preview;
    plan.view.usage = usage;
  }
  // The standalone shell installs the route of the page's address.
  history.replaceState(null, "", `/view/${PATH}/`);
  const probe: Probe = { pans: [] };
  const node = (selected?: CanvasSelected, owner = PATH, box?: Box) => (
    <Root plan={plan}>
      <Pan box={box} owner={owner} probe={probe} selected={selected} />
    </Root>
  );
  const view = renderInShell(fakeAdapter().adapter, PATH, node());
  await act(flush);
  act(() => probe.store!.setSheet("panel"));
  const target: CanvasSelected = { kind: "frame", frame: plan.key };
  probe.named = target;
  view.rerender(node(target));
  const [session] = probe.registry!.values() as ShellFrameSession[];
  assert.ok(session);
  let release = () => {};
  const done = new Promise<void>((resolve) => (release = resolve));
  act(() => probe.pan!.request({ scroll: { done, session }, target }));
  const scrolled = async () => {
    await act(async () => {
      release();
      await done;
      await flush();
    });
    layout.runFrames();
  };
  return { layout, node, probe, scrolled, session, target, view };
}

/** Press a button of the root, as a pointer does. */
export function press(view: { container: HTMLElement }, name: string): void {
  const button = [...view.container.querySelectorAll("button")].find(
    (item) => item.textContent === name,
  );
  assert.ok(button);
  act(() => {
    button.dispatchEvent(
      new window.PointerEvent("pointerdown", { bubbles: true }),
    );
  });
}

/**
 * A test of a waiting pan, whose shell unmounts before the DOM goes. The
 * frame's view has the given usage.
 */
export function testPan(
  name: string,
  run: (pan: Awaited<ReturnType<typeof waitingPan>>) => Promise<void>,
  usage?: CatalogueUsage,
): void {
  test(name, async (t) => {
    const pan = await waitingPan(t, usage);
    try {
      await run(pan);
    } finally {
      pan.view.unmount();
    }
  });
}
