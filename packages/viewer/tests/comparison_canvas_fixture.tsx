/**
 * A loaded comparison of Home on the real canvas stage, for the tests that
 * render its compared frames: Home's live Desktop · Light frame, and below it
 * its live Desktop · Dark frame, which Overlay draws as a stack of the version
 * before and the current version each, and hides while it compares.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import type { ReactNode } from "react";

import type { FrameAdapter } from "@mokly/frame";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { CanvasEntryStage } from "../src/shell/canvas_stage.js";
import {
  stageFrameRef,
  type StageFrame,
} from "../src/shell/canvas_stage_geometry.js";
import { ComparisonCanvas } from "../src/shell/comparison_canvas.js";
import type { ComparisonEnvironment } from "../src/shell/comparison_context.js";
import type { ComparisonFramePlan } from "../src/shell/comparison_rows.js";
import {
  comparedFrames,
  type ComparedFrame,
} from "../src/shell/comparison_selection.js";
import type { ComparisonController } from "../src/shell/use_comparison.js";

import {
  canvasPlans,
  ORIGIN,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";

const ROOT = `${ORIGIN}/mokly-viewer/diffs/generations/one/`;
export const HOME = "product/browse/home";

/** Home's Desktop · Light frame, and below it its Desktop · Dark frame. */
const PLANS: readonly ComparisonFramePlan[] = (
  [
    ["light", "Light"],
    ["dark", "Dark"],
  ] as const
).map(([scheme, title], row) => ({
  column: 0,
  entry: { path: HOME },
  key: `desktop-${scheme}`,
  kind: "desktop",
  label: `Desktop · ${title}`,
  name: `Desktop · ${title}`,
  row,
  scheme,
  viewport: "desktop",
}));

/**
 * Home's live frames, as the workspace gives them to the canvas stage, each
 * with the key of its compared frame.
 */
function liveFrames(): StageFrame[] {
  const plans = canvasPlans(HOME);
  return PLANS.map(({ key }) => {
    const plan = plans.find((each) => each.key === key);
    assert.ok(plan, key);
    return {
      column: plan.column,
      current: true,
      frame: stageFrameRef(plan),
      height: DESKTOP_FRAME_SIZE.height,
      key,
      node: (
        <CanvasLiveFrame
          hasDarkFragments={false}
          plan={plan}
          size={DESKTOP_FRAME_SIZE}
        />
      ),
      row: plan.row,
      width: DESKTOP_FRAME_SIZE.width,
    };
  });
}

/**
 * A loaded Overlay comparison of Home, which the canvas shows in `mode`:
 * Overlay, or the live frames of Current.
 */
function controller(mode: "current" | "overlay"): ComparisonController {
  const generation = { url: ROOT };
  return {
    busy: false,
    generations: new Map([[HOME, generation]]),
    loaded: generation,
    mode,
    presentation: {
      colorScheme: "light",
      mode: "overlay",
      requestedColorScheme: "light",
      viewport: "both",
    },
    refresh: () => undefined,
    retry: () => undefined,
    selectMode: () => undefined,
  };
}

/**
 * Register a DOM for one test of the compared frames, whose frames'
 * documents have fonts and report no focus, as a browser's documents do.
 */
export function registerComparisonDom(t: TestContext): void {
  registerDom(t);
  stubDocumentFonts();
  stubFrameFocus(t);
}

/**
 * Make each frame's document report no focus, as a browser's frame document
 * does until the reader focuses it. happy-dom says that every document has
 * focus and that its body matches `:focus-visible`, so each pane would report
 * keyboard focus, and its frame would become active, as soon as it listens
 * to its document.
 */
function stubFrameFocus(t: TestContext): void {
  // The base prototype that defines `hasFocus`, which every window's
  // documents share.
  let prototype: object = document;
  while (!Object.hasOwn(prototype, "hasFocus"))
    prototype = Object.getPrototypeOf(prototype) as object;
  const original = Object.getOwnPropertyDescriptor(prototype, "hasFocus");
  const hasFocus: unknown = original?.value;
  assert.ok(original && typeof hasFocus === "function");
  Object.defineProperty(prototype, "hasFocus", {
    configurable: true,
    value(this: Document): boolean {
      return this === document && Boolean(hasFocus.call(this));
    },
  });
  t.after(() => Object.defineProperty(prototype, "hasFocus", original));
}

/**
 * Give each document `fonts`, as each browser document has: a pane's frame
 * listens to its document's fonts, and happy-dom gives a document none. A
 * frame's document shares the prototype that this stub extends.
 * `removed_preview_detail.test.tsx` keeps its own copy of this stub.
 */
function stubDocumentFonts(): void {
  const prototype: object = Object.getPrototypeOf(
    Object.getPrototypeOf(document),
  );
  if ("fonts" in prototype) return;
  const sets = new WeakMap<object, EventTarget>();
  Object.defineProperty(prototype, "fonts", {
    configurable: true,
    get(this: object) {
      const known = sets.get(this);
      if (known) return known;
      const created = new EventTarget();
      sets.set(this, created);
      return created;
    },
  });
}

/** An environment that answers every snapshot with a document. */
const environment: ComparisonEnvironment = {
  baseUrl: ORIGIN,
  delivery: () => ({ kind: "live" }),
  fetch: async (input) => {
    const response = new Response("<!doctype html><p>Version</p>", {
      headers: { "content-type": "text/html" },
    });
    Object.defineProperty(response, "url", { value: String(input) });
    return response;
  },
};

/**
 * Home's compared frames, when its comparison changes the desktop views of
 * `schemes`. A frame whose scheme has no view compares the Light view.
 */
export function homeFrames(schemes: readonly ("dark" | "light")[]) {
  return comparedFrames(PLANS, new Map([[HOME, { url: ROOT }]]), () => ({
    compared: {
      basePath: HOME,
      path: HOME,
      reasons: [],
      views: schemes.map((colorScheme) => ({
        colorScheme,
        ignoredIds: [],
        state: "changed" as const,
        viewport: "desktop" as const,
      })),
    },
    usingChanged: new Set(),
  }));
}

/**
 * Home's canvas stage with its live frames, which shows the comparison of
 * `frames` in `mode`, Overlay by default.
 */
export function ComparedHome({
  frames,
  mode = "overlay",
}: {
  frames: readonly ComparedFrame[];
  mode?: "current" | "overlay";
}) {
  return (
    <ComparisonCanvas
      comparison={controller(mode)}
      entryId={HOME}
      entryKind="screen"
      frames={frames}
      plans={new Map(PLANS.map((plan) => [plan.key, plan]))}
      sideKey={undefined}
    >
      <CanvasEntryStage
        fitKey={HOME}
        frames={liveFrames()}
        kind="screen"
        path={HOME}
        title="Home"
      />
    </ComparisonCanvas>
  );
}

/**
 * Render `node`, such as `ComparedHome`, in a live shell on Home, whose live
 * frames mount through `adapter` and whose compared versions read through
 * the fixture's environment.
 */
export function renderComparedHome(adapter: FrameAdapter, node: ReactNode) {
  return renderInShell(adapter, HOME, node, "", environment);
}

/** The cells of the canvas that show, without the hidden live frames. */
function shownCells(container: HTMLElement): Element[] {
  return [...container.querySelectorAll(".mbk-canvas-cell:not([hidden])")];
}

/** Whether each frame that shows on the canvas dims, in the canvas's order. */
export function shownDims(container: HTMLElement): boolean[] {
  return shownCells(container).flatMap((cell) =>
    [...cell.querySelectorAll("figure")].map((figure) =>
      figure.hasAttribute("data-dimmed"),
    ),
  );
}

/** The documents of the frames that show on the canvas, in the canvas's order. */
export function shownPanes(container: HTMLElement): HTMLIFrameElement[] {
  return shownCells(container).flatMap((cell) => [
    ...cell.querySelectorAll("iframe"),
  ]);
}
