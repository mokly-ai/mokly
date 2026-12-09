/**
 * A host's element pick offers the elements of a use case's step frames,
 * which read the map of their screen's view, so the hover outline of the
 * pick stands on the step frame under the pointer. A use case has no
 * Inspect, so no outline shows outside a pick.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter, FrameEvent, FrameMount } from "@mokly/frame";

import { CanvasUseCaseStage } from "../src/shell/canvas_use_case.js";
import { openingUseCaseChoice } from "../src/shell/canvas_use_case_frames.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";

import { ORIGIN, registerDom, renderInShell } from "./canvas_frame_fixture.js";
import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { layout } from "./element_canvas_fixture.js";
import { atMapUrl, elementMount, map } from "./frame_elements_fixture.js";

/** The box of the step screen's `main`, in its boundary list. */
const MAIN = { x: 4, y: 8, width: 120, height: 60 };

test("during a host's element pick, the outline of the element under the pointer stands on its use case's step frame, and no outline shows outside the pick", async (t) => {
  // The view unmounts before the DOM goes.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  const model = shellModelFixture(indexFixture());
  const catalogue = createCatalogue(model);
  const tour = model.useCases.find((useCase) => useCase.path === "tour");
  assert.ok(tour);
  const mounts: { view: FrameMount; mounted: object }[] = [];
  const adapter: FrameAdapter = {
    async mount(_frame, view) {
      const mounted = elementMount();
      mounted.listElementBoundaries = async (elements) =>
        elements.map((element) => ({ element, boxes: [MAIN] }));
      mounts.push({ view, mounted });
      return mounted;
    },
  };
  let registry: ShellFrameRegistry | undefined;
  function Probe() {
    registry = useOptionalShellFrameRegistry();
    return null;
  }
  const view = renderInShell(
    adapter,
    tour.path,
    <>
      <Probe />
      <CanvasUseCaseStage
        catalogue={catalogue}
        choice={openingUseCaseChoice(true)}
        entry={tour}
      />
    </>,
    "",
    {
      baseUrl: ORIGIN,
      fetch: async (input) => atMapUrl(String(input), map),
      delivery: () => ({ kind: "live" }) as const,
    },
  );
  unmount = view.unmount;
  await act(flush);
  assert.ok(registry);
  const shown = registry;
  const second = shown
    .values()
    .find((session) => session.identity.stepIndex === 1);
  assert.ok(second);
  for (const session of shown.values())
    assert.equal((await shown.elements.prepare(session)).kind, "ready");
  const mount = mounts.find(({ mounted }) => mounted === second.mounted);
  assert.ok(mount);
  const emit = (event: FrameEvent) => act(() => mount.view.onEvent?.(event));
  const hover = { type: "hover", key: null, boxes: [], element: 0 } as const;
  const outline = () =>
    view.container.querySelector<HTMLElement>("[data-canvas-hover]");

  emit(hover);
  await act(flush);
  assert.equal(outline(), null);

  act(() => void shown.inspection.claim("pick"));
  const unwatch = shown.elements.watchPick(shown.values(), () => undefined);
  t.after(unwatch);
  emit(hover);
  await act(flush);
  assert.equal(outline()?.dataset.canvasHover, "element");
  assert.equal(outline()?.textContent, "main");
  assert.equal(outline()?.style.getPropertyValue("--mbk-selection-y"), "8");
  const frames = view.container.querySelectorAll("figure");
  assert.equal(frames.length, 2);
  assert.equal(frames[1]?.contains(outline()), true);
});
