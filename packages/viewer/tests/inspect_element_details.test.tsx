/**
 * Inspect's Selection section while the element details of the frame that
 * Inspect lists load: the note `Loading element details…` shows while the
 * frame's element state is pending, in every state of the section, and goes
 * once the map read and its runtime check settle, whatever their result. A
 * failed check gives a selected instance the unavailable note in its place,
 * and a passed check gives no note.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act, cleanup, render, within } from "@testing-library/react";

import type { InspectSelectionState } from "@mokly/ui/inspect-selection";

import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import {
  ShellFrameRegistryProvider,
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import {
  layersModel,
  sessionLayersSources,
} from "../src/shell/layers_model.js";
import { WorkspaceInspect } from "../src/shell/workspace_inspect.js";

import { canvasPlans, registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import {
  addFrame,
  atMapUrl,
  elementMount,
  origin,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { layersInput } from "./layers_input_fixture.js";

const LOADING = "Loading element details…";
const UNAVAILABLE = "Element details aren’t available for this frame.";

/** The Selection section's states, which each keep the note's place. */
const selections = {
  none: { kind: "none" },
  frame: {
    kind: "frame",
    scheme: "Light",
    size: { width: 1280, height: 800 },
    variant: "Home",
  },
  instance: {
    kind: "instance",
    component: { title: "Action" },
    frame: "Desktop · Light",
    props: [],
  },
} as const satisfies Record<string, InspectSelectionState>;

/** The frame registry of the shell, which the test mounts frames in. */
let registry: ShellFrameRegistry | undefined;

function Probe() {
  registry = useOptionalShellFrameRegistry();
  return null;
}

/** The element-details notes that the Selection section in `container` shows. */
function notes(container: HTMLElement): string[] {
  const section = within(container).getByRole("region", { name: "Selection" });
  return [LOADING, UNAVAILABLE].filter(
    (note) => within(section).queryByText(note) !== null,
  );
}

/** Render Inspect of `frame` with `selection`, in a shell frame registry. */
function renderInspect(
  frame: CanvasFramePlan,
  selection: InspectSelectionState,
) {
  return render(
    <ShellFrameRegistryProvider
      baseUrl={origin}
      readEnvironment={{
        baseUrl: origin,
        fetch: async (input) => atMapUrl(String(input)),
      }}
    >
      <Probe />
      <WorkspaceInspect
        model={{
          layers: layersInput(frame),
          props: { body: null },
          reveal: 0,
          selection,
          shown: true,
          usage: { body: null },
        }}
      />
    </ShellFrameRegistryProvider>,
  );
}

/** Show `frame` in Inspect through a mount, as the canvas does. */
function showFrame(frame: CanvasFramePlan, mounted = elementMount()) {
  registry!.elements.setDemand({ inspect: true });
  const added = addFrame(registry!, { mounted });
  added.session.identity = {
    colorScheme: frame.scheme,
    entryPath: frame.entry.path,
    viewport: frame.viewport,
  };
  registry!.changed();
  return added;
}

test("Selection notes that element details load while the listed frame's check is pending, in each state", async (t) => {
  registerDom(t);
  const frame = canvasPlans("product/browse/home")[0];
  assert.ok(frame);
  for (const [name, selection] of Object.entries(selections)) {
    const { container } = renderInspect(frame, selection);
    assert.deepEqual(
      notes(container),
      [],
      name + " before Inspect shows a frame",
    );

    const checkStarted = deferred<void>();
    const check = deferred<void>();
    const mounted = elementMount(async () => {
      checkStarted.resolve();
      await check.promise;
    });
    await act(async () => {
      showFrame(frame, mounted);
      await checkStarted.promise;
    });
    assert.deepEqual(
      notes(container),
      [LOADING],
      name + " while the check runs",
    );

    await act(async () => {
      check.resolve();
      await flush();
    });
    assert.deepEqual(notes(container), [], name + " after the check passes");
    cleanup();
  }
});

test("Selection takes the note from the head's rule: a frame that waits for its first read loads, as the Layers head says", async (t) => {
  registerDom(t);
  const frame = canvasPlans("product/browse/home")[0];
  assert.ok(frame);
  const { container } = renderInspect(frame, selections.none);
  try {
    // The frame has no box yet, so no read moment has come for it.
    const { session } = await act(async () => {
      registry!.elements.setDemand({ inspect: true });
      const added = addFrame(registry!, { shown: false });
      added.session.identity = {
        colorScheme: frame.scheme,
        entryPath: frame.entry.path,
        viewport: frame.viewport,
      };
      registry!.changed();
      await flush();
      return added;
    });
    assert.equal(registry!.elements.getState(session).kind, "idle");
    const { head } = layersModel({
      ...sessionLayersSources(registry!, session),
      entryTitle: "Home",
      titles: new Map(),
    });
    assert.equal(head.elementDetails, "loading");
    assert.deepEqual(notes(container), [LOADING]);
  } finally {
    cleanup();
  }
});

test("once a failed runtime check settles, the loading note leaves, and with an instance selected the unavailable note takes its place", async (t) => {
  registerDom(t);
  const frame = canvasPlans("product/browse/home")[0];
  assert.ok(frame);
  // The notes of each state once the check fails.
  const cases = [
    ["none", []],
    ["instance", [UNAVAILABLE]],
  ] as const;
  for (const [name, failed] of cases) {
    const { container } = renderInspect(frame, selections[name]);
    const checkStarted = deferred<void>();
    const check = deferred<void>();
    const mounted = elementMount(async () => {
      checkStarted.resolve();
      await check.promise;
    });
    const shown = await act(async () => {
      const added = showFrame(frame, mounted);
      await checkStarted.promise;
      return added;
    });
    assert.deepEqual(
      notes(container),
      [LOADING],
      name + " while the check runs",
    );

    await act(async () => {
      check.reject(new Error("The page changed."));
      await flush();
    });
    assert.equal(
      registry!.elements.getState(shown.session).kind,
      "unavailable",
      name,
    );
    assert.deepEqual(notes(container), failed, name + " after the check fails");
    cleanup();
  }
});
