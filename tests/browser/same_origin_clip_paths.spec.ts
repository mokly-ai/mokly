import { expect, type Page } from "@playwright/test";

import type { Box } from "../../packages/frame/src/frame_adapter.js";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

/** Each shape clips a box of 100 by 40 pixels, and `shown` lies in that box. */
const shapes = [
  { clipPath: "inset(10px 20px 5px 50%)", shown: [50, 10, 30, 25] },
  { clipPath: "inset(calc(50% - 10px) 0px)", shown: [0, 10, 100, 20] },
  { clipPath: "inset(0px) content-box", shown: [10, 5, 80, 30] },
  { clipPath: "circle()", shown: [30, 0, 40, 40] },
  { clipPath: "circle(10px at 30px 20px)", shown: [20, 10, 20, 20] },
  { clipPath: "ellipse(25% farthest-side at 50% 25%)", shown: [25, 0, 50, 40] },
  { clipPath: "polygon(evenodd, 0 0, 50% 0, 50% 100%)", shown: [0, 0, 50, 40] },
  { clipPath: 'path("M 0 0 L 10 10 Z")', shown: [0, 0, 100, 40] },
  { clip: "rect(5px, 60px, auto, 10px)", shown: [10, 5, 50, 35] },
] as const;

const place = (index: number) => ({
  left: 10 + (index % 3) * 120,
  top: 10 + Math.floor(index / 3) * 50,
});

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `${shapes
      .map(({ shown: _, ...clip }, index) => {
        const style = {
          position: "fixed",
          ...place(index),
          boxSizing: "border-box",
          width: 100,
          height: 40,
          padding: "5px 10px",
          background: "red",
          ...clip,
        };
        return `<div id="shape-${index}" style={${JSON.stringify(style)}} />`;
      })
      .join("")}
      <div style={{position:"fixed",left:10,top:170,width:100,height:20}}>
        <span id="screen-reader-text" style={{position:"absolute",width:1,height:1,overflow:"hidden",clipPath:"inset(50%)"}}>Only for screen readers</span>
      </div>
      <div style={{position:"absolute",left:130,top:170,width:50,height:10,transform:"scale(2)",transformOrigin:"0 0",clipPath:"inset(0 0 0 10px)"}}>
        <div id="scaled" style={{width:50,height:10,background:"red"}} />
      </div>
      <div style={{position:"absolute",left:250,top:170,width:100,height:20,clipPath:"inset(0 0 0 50%)"}}>
        <div id="fixed-below-path" style={{position:"fixed",left:250,top:170,width:100,height:20,background:"red"}} />
      </div>
      <div style={{position:"fixed",left:10,top:210,width:100,height:20}}>
        <div id="under-path" style={{height:20,background:"red"}} />
        <div style={{position:"absolute",left:20,top:0,width:60,height:20,background:"black",clipPath:"inset(0 0 0 50%)"}} />
      </div>
      <div style={{position:"fixed",left:250,top:200,width:60}}>
        <span style={{clipPath:"inset(0)"}}>First<br /><span id="second-line" style={{display:"inline-block",marginTop:20,width:60,height:20,background:"red"}} /></span>
      </div>
      <div style={{position:"absolute",left:10,top:250,width:50,height:10,overflow:"hidden",clipPath:"inset(50%)",transform:"translateX(0)"}}>
        <dialog id="dialog" style={{margin:0,left:130,top:210,width:100,height:20,padding:0,border:0,background:"red"}} />
      </div>`,
  });
});
test.afterAll(async () => fixture?.close());

async function boxesFor(page: Page, ids: readonly string[]) {
  const idOf = await listedIds(page);
  // Read the boxes that the adapter sends to a host, in the order of the ids.
  return page.evaluate(async (elements) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const listed = await mounted.listElementBoundaries!(elements);
    return elements.map(
      (id) => listed.find(({ element }) => element === id)!.boxes,
    );
  }, ids.map(idOf));
}

test("a clip path cuts each box to the bounds of its shape", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const boxes = await boxesFor(
    page,
    shapes.map((_, index) => `shape-${index}`),
  );
  expect(boxes).toEqual(
    shapes.map(({ shown: [x, y, width, height] }, index): Box[] => {
      const { left, top } = place(index);
      return [{ x: left + x, y: top + y, width, height }];
    }),
  );
});

test("a clip path hides text for screen readers, clips below itself, and limits a cover", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  expect(
    await boxesFor(page, [
      "screen-reader-text",
      "scaled",
      "fixed-below-path",
      "under-path",
      "second-line",
    ]),
  ).toEqual([
    [],
    [{ x: 150, y: 170, width: 80, height: 20 }],
    [{ x: 300, y: 170, width: 50, height: 20 }],
    [
      { x: 10, y: 210, width: 50, height: 20 },
      { x: 90, y: 210, width: 20, height: 20 },
    ],
    [],
  ]);
});

test("an open modal dialog keeps its box inside a clipped parent and a clipped page", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  // The frame's page has no control that clips it or opens the dialog.
  await page.evaluate(() => {
    const doc =
      document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
    doc.documentElement.style.clipPath = "inset(0 0 0 90%)";
    doc.querySelector("dialog")!.showModal();
  });
  await expect(page.frameLocator("#frame").getByRole("dialog")).toBeVisible();
  expect(await boxesFor(page, ["dialog"])).toEqual([
    [{ x: 130, y: 210, width: 100, height: 20 }],
  ]);
});
