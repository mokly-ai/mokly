import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { builtMap, numberFor } from "./same_origin_element_map.js";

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
    </div>`,
    actionRender:
      '(props) => <div id={props.label} style={{height:20,background:"red"}} />',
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
]) {
  test(name, async ({ page, request }) => {
    const map = await builtMap(request, fixture);
    const { count, tagChecksum } = map;
    const key = fixture.usage.instances.find(
      (instance) => instance.id === id,
    )!.key;
    await mountLocalFrame(page, fixture);
    // Read the boxes the adapter sends to a host for the same target.
    const boxes = await page.evaluate(
      async ({ mapCheck, element, key }) => {
        const { mounted } = window as unknown as FrameTestWindow;
        await mounted.checkElements!(mapCheck);
        const [boundary] = await mounted.listElementBoundaries!([element]);
        const instance = (await mounted.listInstanceBoundaries()).find(
          (boundary) => boundary.key === key,
        )!;
        return {
          element: boundary!.boxes,
          instance: instance.ranges.flatMap(({ boxes }) => boxes),
        };
      },
      { mapCheck: { count, tagChecksum }, element: numberFor(map, id), key },
    );
    expect(boxes).toEqual({ element: visible, instance: visible });
  });
}
