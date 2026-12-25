import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

/**
 * Each case styles the parent of a target of 40 by 10 pixels. A parent that
 * holds the target clips it to 20 pixels. Each other parent lets it escape.
 */
const parents = [
  { style: { position: "relative" }, absolute: 20, fixed: 40 },
  { style: { transform: "translateX(0)" }, absolute: 20, fixed: 20 },
  { style: { translate: "0px" }, absolute: 20, fixed: 20 },
  { style: { filter: "grayscale(0)" }, absolute: 20, fixed: 20 },
  { style: { contain: "layout" }, absolute: 20, fixed: 20 },
  { style: { contentVisibility: "auto" }, absolute: 20, fixed: 20 },
  { style: { transformStyle: "preserve-3d" }, absolute: 20, fixed: 20 },
  { style: { willChange: "opacity, transform" }, absolute: 20, fixed: 20 },
  { style: { willChange: "position" }, absolute: 20, fixed: 40 },
  { style: { willChange: "my-transform" }, absolute: 40, fixed: 40 },
  {
    style: { display: "table-row", contentVisibility: "auto" },
    absolute: 40,
    fixed: 40,
  },
  { style: { opacity: 0.5 }, absolute: 40, fixed: 40 },
] as const;
const positions = ["absolute", "fixed"] as const;

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `${parents
      .flatMap(({ style }, row) =>
        positions.map((position, column) => {
          const outer = {
            position: "absolute",
            left: 10 + column * 60,
            top: 10 + row * 20,
          };
          const parent = {
            width: 20,
            height: 10,
            overflow: "hidden",
            ...style,
          };
          return `<div style={${JSON.stringify(outer)}}><div style={${JSON.stringify(parent)}}>
            <div id="${position}-${row}" style={{position:"${position}",width:40,height:10,background:"red"}} />
          </div></div>`;
        }),
      )
      .join("")}
      <div style={{position:"absolute",left:150,top:10}}>
        <svg width="20" height="10" style={{display:"block"}}><foreignObject width="100" height="10">
          <div id="in-drawing" style={{position:"absolute",width:40,height:10,background:"red"}} />
        </foreignObject></svg>
      </div>
      <div style={{position:"absolute",left:150,top:30}}>
        <div style={{width:20,height:10,overflow:"hidden"}}><div style={{display:"contents",position:"relative"}}>
          <div id="below-boxless" style={{position:"absolute",width:40,height:10,background:"red"}} />
        </div></div>
      </div>`,
  });
});
test.afterAll(async () => fixture?.close());

test("an overflow box clips a target only when it holds it in CSS", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const idOf = await listedIds(page);
  const elements = [
    ...parents.flatMap((_, row) =>
      positions.map((position) => idOf(`${position}-${row}`)),
    ),
    idOf("in-drawing"),
    idOf("below-boxless"),
  ];
  // Read the boxes that the adapter sends to a host.
  const widths = await page.evaluate(async (elements) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const listed = await mounted.listElementBoundaries!(elements);
    return elements.map((id) =>
      listed
        .find(({ element }) => element === id)!
        .boxes.map(({ width }) => width),
    );
  }, elements);
  expect(widths).toEqual([
    ...parents.flatMap(({ absolute, fixed }) => [[absolute], [fixed]]),
    [20],
    [40],
  ]);
});
