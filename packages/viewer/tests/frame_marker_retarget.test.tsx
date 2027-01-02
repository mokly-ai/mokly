/**
 * A marker whose host gives its id another target draws nothing until the
 * viewer measures that target, so its content never stands at the place of the
 * old one.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import type { ViewerMarker } from "../src/host/types.js";
import { readMarkerTargets } from "../src/shell/host_targets.js";
import { MarkerLayer } from "../src/shell/marker_layer.js";
import { MarkerStore } from "../src/shell/marker_store.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  mainElement,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** The fixture's `main` with the id 1, and an `aside` with the id 2 after it. */
const twoElements: ElementLayers = {
  layers: [
    ...fixtureLayers.layers,
    { ...fixtureLayers.layers[0]!, element: 2, tag: "aside", className: null },
  ],
  places: [],
};

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}

test("a marker that changes its target shows again only at the new one, and a marker that keeps its target stays", async (t) => {
  const mounted = elementMount(async () => twoElements);
  let answer = Promise.resolve();
  mounted.listElementBoundaries = async (elements) => {
    await answer;
    return elements.map((element) => ({
      element,
      boxes: [{ x: 0, y: element * 50, width: 40, height: 20 }],
    }));
  };
  const host = await elementHost(t, { mounted });
  const aside = {
    ...host.element,
    path: [1],
    tag: "aside",
    className: null,
  };
  const marker = (id: string, element: typeof host.element): ViewerMarker => ({
    id,
    element,
    content: <span>{id}</span>,
  });
  const top = (id: string) =>
    host.rendered.queryByText(id)?.parentElement?.style.top;
  host.update([marker("moved", host.element), marker("kept", host.element)]);
  await settleGeometry();
  assert.deepEqual([top("moved"), top("kept")], ["50px", "50px"]);

  const held = deferred<void>();
  answer = held.promise;
  host.update([marker("moved", aside), marker("kept", host.element)]);
  await settleGeometry();
  assert.deepEqual([top("moved"), top("kept")], [undefined, "50px"]);

  held.resolve();
  await settleGeometry();
  assert.deepEqual([top("moved"), top("kept")], ["100px", "50px"]);
  assert.deepEqual(host.errors, []);
});

test("the marker layer draws no content at a placement of an earlier target", (t) => {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const element = mainElement("desktop");
  const marker = (path: readonly number[]): ViewerMarker => ({
    id: "pin",
    element: { ...element, path },
    content: <span>pin</span>,
  });
  const store = new MarkerStore();
  store.set([
    {
      id: "pin",
      rect: { left: 0, top: 20, width: 40, height: 20 },
      status: "visible",
      target: readMarkerTargets([marker([0])]).list[0]!,
    },
  ]);
  const view = render(<MarkerLayer markers={[marker([0])]} store={store} />);
  unmount = view.unmount;
  assert.ok(view.getByText("pin"));
  view.rerender(<MarkerLayer markers={[marker([1])]} store={store} />);
  assertSameElement(view.queryByText("pin"), null);
});

test("an entry without a usable id hides no marker whose id is empty", (t) => {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const markers = [
    { id: "", element: mainElement("desktop"), content: <span>pin</span> },
    { id: 42 } as unknown as ViewerMarker,
  ];
  const [target] = readMarkerTargets(markers).list;
  const store = new MarkerStore();
  store.set([
    {
      id: "",
      rect: { left: 0, top: 20, width: 40, height: 20 },
      status: "visible",
      target: target!,
    },
  ]);
  const view = render(<MarkerLayer markers={markers} store={store} />);
  unmount = view.unmount;
  assert.ok(view.getByText("pin"));
});

test("a list that repeats an id draws no marker at the placements of the earlier list", (t) => {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const pin = {
    id: "pin",
    element: mainElement("desktop"),
    content: <span>pin</span>,
  };
  const store = new MarkerStore();
  store.set([
    {
      id: "pin",
      rect: { left: 0, top: 20, width: 40, height: 20 },
      status: "visible",
      target: readMarkerTargets([pin]).list[0]!,
    },
  ]);
  const view = render(<MarkerLayer markers={[pin]} store={store} />);
  unmount = view.unmount;
  assert.ok(view.getByText("pin"));
  const repeated = { id: "pin", element: null, content: null };
  view.rerender(
    <MarkerLayer
      markers={[pin, repeated as unknown as ViewerMarker]}
      store={store}
    />,
  );
  assertSameElement(view.queryByText("pin"), null);
});
