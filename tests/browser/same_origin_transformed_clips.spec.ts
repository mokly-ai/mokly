import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({ body: `<div id="stage" />` });
});
test.afterAll(async () => fixture?.close());

const place =
  "position:absolute;left:150px;top:150px;transform-origin:top left;";
/** A box with a client area of 140 by 60 pixels. */
const box = (style: string, content: string) =>
  `<div id="box" style="${place}width:140px;height:60px;overflow:hidden;border:0 solid black;${style}">${content}</div>`;
const target = (width: number, height: number, style = "") =>
  `<div id="target" style="width:${width}px;height:${height}px;${style}"></div>`;
const space = (height: number) => `<div style="height:${height}px"></div>`;
const drawing = (size: number, style: string) =>
  `<svg width="${size}" height="${size / 2}" style="${place}${style}">
    <rect id="target" width="${size}" height="${size / 2}" />
  </svg>`;

/** Show one case in the frame, and give the session id of its target. */
async function show(page: Page, content: string): Promise<number> {
  await page
    .frameLocator("#frame")
    .locator("#stage")
    .evaluate((stage, content) => {
      stage.innerHTML = content;
    }, content);
  return (await listedIds(page))("target");
}

test("a transformed container cuts a target where the browser stops its paint", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  // Each case gives the left, top, right, and bottom edges of the paint.
  const cases: [name: string, content: string, paint: number[] | null][] = [
    [
      "a quarter turn moves the bottom border to the left",
      box(
        "border-bottom-width:20px;transform:rotate(90deg)",
        target(40, 10, "margin-left:100px"),
      ),
      [140, 250, 150, 290],
    ],
    [
      "a quarter turn keeps the origin inside all borders",
      box("border-width:10px;transform:rotate(90deg)", target(10, 10)),
      [130, 160, 140, 170],
    ],
    [
      "a turned scroller hides the content below its client area",
      box(
        "border-bottom-width:20px;overflow:auto;transform:rotate(90deg)",
        space(62) + target(60, 10) + space(20),
      ),
      null,
    ],
    [
      "a parent turns the container",
      `<div style="${place}transform:rotate(90deg)">${box("position:static;border-width:10px", target(10, 10))}</div>`,
      [130, 160, 140, 170],
    ],
    [
      "a mirror moves the left border to the right",
      box(
        "border-left-width:20px;transform:scaleX(-1)",
        target(20, 10, "margin-left:120px"),
      ),
      [0, 150, 10, 160],
    ],
    [
      "an oblique turn cuts with the turned edge",
      box(
        "width:100px;height:100px;transform:rotate(45deg)",
        target(80, 20, "margin-left:60px"),
      ),
      [178.28, 192.43, 220.71, 234.85],
    ],
    [
      "a drawing turns",
      drawing(40, "transform:rotate(90deg)"),
      [130, 150, 150, 190],
    ],
    [
      "a drawing scales",
      drawing(40, "transform:scale(2)"),
      [150, 150, 230, 190],
    ],
    [
      "a drawing scales its view box",
      `<svg viewBox="0 0 180 80" width="360" height="160" style="position:absolute;left:20px;top:50px">
        <foreignObject width="180" height="80">
          ${box("position:static;border-bottom-width:20px", space(50) + target(60, 10))}
        </foreignObject>
      </svg>`,
      [20, 150, 140, 170],
    ],
    [
      "a drawing stretches a turned container",
      `<svg viewBox="0 0 100 100" preserveAspectRatio="none" width="200" height="100" style="position:absolute;left:20px;top:50px">
        <foreignObject width="100" height="100">
          ${box("position:static;margin-left:50px;width:40px;height:40px;transform:rotate(45deg)", target(80, 20))}
        </foreignObject>
      </svg>`,
      [91.72, 50, 176.57, 92.43],
    ],
    [
      "an inline image takes its own turn",
      `<div style="${place}transform:rotate(90deg)">
        <img id="target" alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E" style="width:80px;height:40px;display:inline;transform-origin:top left;transform:rotate(-90deg);clip-path:inset(0 0 0 75%)" />
      </div>`,
      [210, 150, 230, 190],
    ],
  ];
  const boxes: [string, number[] | null][] = [];
  for (const [name, content] of cases) {
    const element = await show(page, content);
    const shown = await page.evaluate(async (element) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const [boundary] = await mounted.listElementBoundaries!([element]);
      return boundary!.boxes.flatMap(({ x, y, width, height }) =>
        [x, y, x + width, y + height].map(
          (edge) => Math.round(edge * 100) / 100,
        ),
      );
    }, element);
    boxes.push([name, shown.length ? shown : null]);
  }
  expect(boxes).toEqual(cases.map(([name, , paint]) => [name, paint]));
});

test("a clip margin of the document keeps the visible part of the page", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const element = await show(
    page,
    `<style>html { overflow: clip; overflow-clip-margin: 1px; }</style>
    <div style="${place}">${target(20, 20)}</div>`,
  );
  const boxes = await page.evaluate(async (element) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const [boundary] = await mounted.listElementBoundaries!([element]);
    return boundary!.boxes;
  }, element);
  expect(boxes).toEqual([{ x: 150, y: 150, width: 20, height: 20 }]);
});

test("a scroll request moves a transformed scroller as far as its target needs", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const row = `<div style="width:320px;display:flex">${target(20, 10, "margin-left:300px")}</div>`;
  const column = (height: number) => space(height) + target(60, 10) + space(20);
  const cases: [name: string, content: string, offset: [number, number]][] = [
    [
      "a quarter turn",
      box(
        "border-bottom-width:20px;overflow:auto;transform:rotate(90deg)",
        column(175),
      ),
      [0, 125],
    ],
    ["a mirror", box("overflow:auto;transform:scaleX(-1)", row), [180, 0]],
    [
      "a scale",
      box(
        "border-bottom-width:20px;overflow:auto;transform:scale(2)",
        column(85),
      ),
      [0, 35],
    ],
    [
      "an oblique turn",
      box("overflow:auto;transform:rotate(30deg)", column(175)),
      [0, 145],
    ],
  ];
  const offsets: [string, number[]][] = [];
  for (const [name, content] of cases) {
    const element = await show(page, content);
    const offset = await page.evaluate(async (element) => {
      const { mounted } = window as unknown as FrameTestWindow;
      await mounted.scrollToElement!(element);
      const scroller = document
        .querySelector<HTMLIFrameElement>("#frame")!
        .contentDocument!.getElementById("box")!;
      return [scroller.scrollLeft, scroller.scrollTop];
    }, element);
    offsets.push([name, offset]);
  }
  expect(offsets).toEqual(cases.map(([name, , offset]) => [name, offset]));
});
