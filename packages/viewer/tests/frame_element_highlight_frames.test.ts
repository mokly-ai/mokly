/**
 * The match of an element highlight of several frames: a frame whose list
 * changed after its match, while another frame still measured, matches
 * again, alone, in its latest list.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { ElementLayer, ElementLayers } from "@mokly/frame";

import type { ElementRef } from "../src/host/types.js";
import { measureElementHighlight } from "../src/shell/frame_element_inspection.js";
import type { ShellFrameRegistry } from "../src/shell/frame_registry.js";

import {
  addFrame,
  elementMount,
  elementRegistry,
  layers,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** The page after a script put an equal `main`, session id 5, in place. */
const replaced: ElementLayers = {
  layers: [{ ...layers.layers[0]!, element: 5 }],
  places: [],
};

/** The `main` of the light home view of `viewport`, outside every region. */
const main = (viewport: "desktop" | "mobile"): ElementRef => ({
  screenPath: "home",
  viewport,
  colorScheme: "light",
  owner: null,
  path: [0],
  tag: "main",
  id: null,
  className: null,
  text: 2166136261,
});

/** A frame whose lists give `page.layers`, and whose measurements wait for `held`. */
function pageFrame(
  registry: ShellFrameRegistry,
  viewport: "desktop" | "mobile",
  held: Promise<void> = Promise.resolve(),
) {
  const page = { layers, reads: [] as number[][] };
  const mounted = elementMount(async () => page.layers);
  mounted.listElementBoundaries = async (elements) => {
    page.reads.push([...elements]);
    await held;
    return elements.map((element) => ({ element, boxes: [] }));
  };
  return { page, ...addFrame(registry, { mounted, viewport }) };
}

test("a highlight matches again only the frame whose list changed while another frame measured", async () => {
  const { registry } = elementRegistry();
  const answer = deferred<void>();
  const desktop = pageFrame(registry, "desktop");
  const mobile = pageFrame(registry, "mobile", answer.promise);
  const call = measureElementHighlight(
    registry,
    [desktop.session, mobile.session],
    [main("desktop"), main("mobile")],
    () => true,
  );
  await setImmediate();
  // The desktop page puts an equal `main` in place after its match, and the
  // desktop frame lists again while the mobile measurement waits.
  desktop.page.layers = replaced;
  registry.emit(desktop.session, { type: "layers" });
  await setImmediate();
  answer.resolve();
  const outcome = await call.then(
    (frames) =>
      frames.map(({ session, elements, layers: matched }) => {
        const state = registry.elements.getState(session);
        return {
          viewport: session.identity.viewport,
          elements: [...elements],
          latest: state.kind === "ready" && state.layers === matched,
        };
      }),
    (error: { code?: unknown }) => error.code,
  );
  assert.deepEqual(outcome, [
    { viewport: "desktop", elements: [5], latest: true },
    { viewport: "mobile", elements: [1], latest: true },
  ]);
  assert.deepEqual(
    { desktop: desktop.page.reads, mobile: mobile.page.reads },
    { desktop: [[1], [5]], mobile: [[1]] },
  );
});

test("a highlight that finds its element by a guess measures only that element", async () => {
  const { registry } = elementRegistry();
  const frame = pageFrame(registry, "desktop");
  // A `ul` with Apples, Pears, and Plums, session ids 2 to 4, after Pears
  // moved before Apples.
  const ul = { ...layers.layers[0]!, tag: "ul" };
  const item = (element: number, text: number): ElementLayer => ({
    ...ul,
    element,
    tag: "li",
    parent: 1,
    className: "item",
    text,
  });
  frame.page.layers = {
    layers: [ul, item(3, 102), item(2, 101), item(4, 103)],
    places: [],
  };
  // Pears, described as the second item, scores 10. Apples, now at that
  // path, scores 6.
  const pears = {
    ...main("desktop"),
    path: [0, 1],
    tag: "li",
    className: "item",
    text: 102,
  };
  const outcome = await measureElementHighlight(
    registry,
    [frame.session],
    [pears],
    () => true,
  ).then(
    (frames) => frames.map(({ elements }) => [...elements]),
    (error: { code?: unknown }) => error.code,
  );
  assert.deepEqual(outcome, [[3]]);
  assert.deepEqual(frame.page.reads, [[3]]);
});
