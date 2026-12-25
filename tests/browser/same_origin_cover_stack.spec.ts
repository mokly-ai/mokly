import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div style={{position:"fixed",left:24,top:24,width:100,height:20}}>
      <action.Component moklyInstance="under-transparent" label="under-transparent" />
      <div style={{position:"absolute",left:35,top:0,width:35,height:20,background:"black",zIndex:1}} />
      <div style={{position:"absolute",left:35,top:0,width:35,height:20,opacity:0,zIndex:2}} />
    </div>
    <div style={{position:"fixed",left:24,top:64,width:100,height:20}}>
      <action.Component moklyInstance="under-wrapper" label="under-wrapper" />
      <div style={{position:"absolute",left:35,top:0,width:35,height:20,pointerEvents:"none"}}>
        <div style={{height:20,background:"black",pointerEvents:"auto",opacity:0}} />
      </div>
    </div>
    <div style={{position:"fixed",left:24,top:104,width:100,height:20}}>
      <action.Component moklyInstance="under-third-layer" label="under-third-layer" />
      <div style={{position:"absolute",left:35,top:0,width:35,height:20,background:"black",zIndex:1}} />
      <div style={{position:"absolute",left:45,top:0,width:10,height:20,background:"blue",zIndex:2}} />
    </div>
    <div style={{position:"fixed",left:24,top:144,width:100,height:20}}>
      <action.Component moklyInstance="under-visible-child" label="under-visible-child" />
      <div style={{position:"absolute",left:10,top:0,width:80,height:20,visibility:"hidden"}}>
        <div style={{width:35,height:20,marginLeft:25,background:"black",visibility:"visible"}} />
      </div>
    </div>
    <div style={{position:"fixed",left:24,top:184,width:100,height:20}}>
      <action.Component moklyInstance="under-boxless-parent" label="under-boxless-parent" />
      <div style={{display:"contents",opacity:0}}>
        <div style={{position:"absolute",left:35,top:0,width:35,height:20,background:"black"}} />
      </div>
    </div>
    <div style={{position:"fixed",left:24,top:224,width:100,height:20,visibility:"hidden"}}>
      <div style={{visibility:"visible"}}><action.Component moklyInstance="in-hidden" label="in-hidden" /></div>
    </div>
    <details style={{position:"fixed",left:224,top:64,width:100}}>
      <summary>Closed</summary>
      <action.Component moklyInstance="in-closed-details" label="in-closed-details" />
    </details>
    <details style={{position:"fixed",left:224,top:104,width:100}}>
      <summary>Closed</summary>
      <action.Component moklyInstance="closed-text" label="text" />
    </details>
    <details style={{position:"fixed",left:224,top:144,width:100}}>
      <summary style={{display:"contents"}}><action.Component moklyInstance="summary-text" label="text" /></summary>
    </details>
    <style>{"#shown::details-content { content-visibility: visible; }"}</style>
    <details id="shown" style={{position:"fixed",left:224,top:224,width:100}}>
      <summary>Closed</summary>
      <action.Component moklyInstance="shown-text" label="text" />
    </details>
    <div style={{position:"fixed",left:224,top:184,width:100,height:20,contentVisibility:"hidden"}}>
      <action.Component moklyInstance="skipped-text" label="text" />
    </div>
    <div style={{position:"fixed",left:224,top:24,width:100,height:20}}>
      <span style={{contentVisibility:"hidden"}}><action.Component moklyInstance="inline-text" label="text" /></span>
    </div>`,
    actionRender:
      '(props) => props.label === "text" ? "Plain text" : <div id={props.label} style={{height:20,background:"red"}} />',
  });
});
test.afterAll(async () => fixture?.close());

for (const { name, id, visible } of [
  {
    name: "an opaque strip still cuts under a transparent layer",
    id: "under-transparent",
    visible: [
      { x: 24, y: 24, width: 35, height: 20 },
      { x: 94, y: 24, width: 30, height: 20 },
    ],
  },
  {
    name: "a transparent child leaves the box below its unpainted wrapper intact",
    id: "under-wrapper",
    visible: [{ x: 24, y: 64, width: 100, height: 20 }],
  },
  {
    name: "an opaque strip still cuts under a narrower painted layer",
    id: "under-third-layer",
    visible: [
      { x: 24, y: 104, width: 35, height: 20 },
      { x: 94, y: 104, width: 30, height: 20 },
    ],
  },
  {
    name: "a visible child of a hidden wrapper cuts only its own strip",
    id: "under-visible-child",
    visible: [
      { x: 24, y: 144, width: 35, height: 20 },
      { x: 94, y: 144, width: 30, height: 20 },
    ],
  },
  {
    name: "an opaque strip still cuts inside a transparent parent that has no box",
    id: "under-boxless-parent",
    visible: [
      { x: 24, y: 184, width: 35, height: 20 },
      { x: 94, y: 184, width: 30, height: 20 },
    ],
  },
  {
    name: "a visible target keeps its box inside a hidden wrapper",
    id: "in-hidden",
    visible: [{ x: 24, y: 224, width: 100, height: 20 }],
  },
  {
    name: "a target inside closed details has no box",
    id: "in-closed-details",
    visible: [],
  },
]) {
  test(name, async ({ page }) => {
    const key = fixture.usage.instances.find(
      (instance) => instance.id === id,
    )!.key;
    await mountLocalFrame(page, fixture);
    const element = (await listedIds(page))(id);
    // Read the boxes the adapter sends to a host for the same target.
    const boxes = await page.evaluate(
      async ({ element, key }) => {
        const { mounted } = window as unknown as FrameTestWindow;
        const [boundary] = await mounted.listElementBoundaries!([element]);
        const instance = (await mounted.listInstanceBoundaries()).find(
          (boundary) => boundary.key === key,
        )!;
        return {
          element: boundary!.boxes,
          instance: instance.ranges.flatMap(({ boxes }) => boxes),
        };
      },
      { element, key },
    );
    expect(boxes).toEqual({ element: visible, instance: visible });
  });
}

test("text directly in skipped content has no box, and text that a closed section shows keeps its box", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  // Read the boxes the adapter sends to a host for each text.
  const counts = await page.evaluate(
    async (keys) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const listed = await mounted.listInstanceBoundaries();
      return keys.map(
        (key) =>
          listed
            .find((boundary) => boundary.key === key)!
            .ranges.flatMap(({ boxes }) => boxes).length,
      );
    },
    [
      "closed-text",
      "skipped-text",
      "summary-text",
      "shown-text",
      "inline-text",
    ].map(
      (id) =>
        fixture.usage.instances.find((instance) => instance.id === id)!.key,
    ),
  );
  expect(counts).toEqual([0, 0, 1, 1, 1]);
});
