import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<template><p>Template content</p></template>
      <noscript><p>Fallback</p></noscript>
      <svg width="0" height="0"><defs><linearGradient id="gradient" /></defs></svg>
      <math><mi>x</mi></math>
      <action.Component moklyInstance="keyboard" label="Keyboard target" />
      <p id="outside">Outside</p>
      <div style={{position:"relative",width:80,height:18,overflow:"hidden"}}>
        <div id="clipped" style={{boxSizing:"border-box",width:160,height:40,border:"2px solid",padding:"6px 12px"}} />
        <div style={{position:"absolute",top:0,left:0,width:20,height:18,zIndex:1,background:"black"}} />
      </div>
      <div style={{width:80,lineHeight:"20px"}}><span id="wrapped">First<br/>Second</span></div>
      <div id="hidden" hidden />
      <div style={{width:160,height:50,overflow:"auto"}}>
        <div style={{height:200}} />
        <MockLink to="action"><span id="link">Open Action</span></MockLink>
      </div>
      <div style={{position:"fixed",left:260,top:24,width:100,height:20}}>
        <div id="partial-cover-target" style={{height:20,background:"red"}} />
        <div style={{position:"absolute",left:50,top:0,width:30,height:20,overflow:"hidden",pointerEvents:"none"}}>
          <div style={{width:50,height:20,background:"black",pointerEvents:"auto"}} />
        </div>
      </div>
      <div style={{position:"fixed",left:260,top:54,width:100,height:20}}>
        <div id="transparent-cover-target" style={{height:20,background:"red"}} />
        <div style={{position:"absolute",left:10,top:0,width:20,height:20,background:"black",opacity:0}} />
        <div style={{position:"absolute",left:50,top:0,width:30,height:20,opacity:0,pointerEvents:"none"}}>
          <div style={{height:20,background:"black",pointerEvents:"auto"}} />
        </div>
      </div>
      <div style={{position:"fixed",left:260,top:84,width:100,height:20}}>
        <div id="clip-margin-cover-target" style={{width:60,height:20,background:"red"}} />
        <div style={{position:"absolute",left:80,top:0,width:20,height:20,overflow:"clip",overflowClipMargin:"40px"}}>
          <div style={{width:20,height:20,marginLeft:-30,background:"black"}} />
        </div>
      </div>
      <div style={{position:"fixed",left:260,top:114,width:100,height:20}}>
        <div id="escaping-cover-target" style={{width:60,height:20,background:"red"}} />
        <div style={{width:10,height:10,overflow:"hidden"}}>
          <div style={{position:"absolute",left:50,top:0,width:20,height:20,background:"black"}} />
        </div>
      </div>
      <div id="body-cover-target" style={{position:"fixed",left:260,top:144,width:60,height:20,background:"red"}} />
      <div id="body-cover" />
      <form id="named-controls" style={{position:"absolute",left:260,top:174,width:60,height:20,clipPath:"inset(0)"}}>
        <input type="hidden" name="checkVisibility" /><input type="hidden" name="matches" /><input type="hidden" name="getBoundingClientRect" />
      </form>`,
    actionRender: '(props) => <button id="keyboard">{props.label}</button>',
  });
});
test.afterAll(async () => fixture?.close());

test("a same-origin mount lists its layers, measures its elements, and keeps their ids after a move", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const idOf = await listedIds(page);
  const clipped = idOf("clipped");
  const wrapped = idOf("wrapped");
  const hidden = idOf("hidden");
  const link = idOf("link");
  // The test host calls the adapter without drawing measurements in the frame.
  const measured = await page.evaluate(
    async ({ clipped, wrapped, hidden }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      return {
        listed: await mounted.listElementBoundaries!([
          hidden,
          wrapped,
          clipped,
        ]),
        clipped: await mounted.elementBoxModel!(clipped),
        hidden: await mounted.elementBoxModel!(hidden),
      };
    },
    { clipped, wrapped, hidden },
  );
  expect(measured.clipped).toMatchObject({
    box: { width: 160, height: 40 },
    border: { top: 2, right: 2, bottom: 2, left: 2 },
    padding: { top: 6, right: 12, bottom: 6, left: 12 },
  });
  const { x, y } = measured.clipped!.box;
  expect(measured.hidden).toBeNull();
  expect(measured.listed.map(({ element }) => element)).toEqual([
    clipped,
    wrapped,
    hidden,
  ]);
  expect(measured.listed[0]!.boxes).toEqual([
    { x: x + 20, y, width: 60, height: 18 },
  ]);
  expect(measured.listed[1]!.boxes).toHaveLength(2);
  expect(measured.listed[2]!.boxes).toEqual([]);

  const scrollTarget = page
    .frameLocator("#frame")
    .getByRole("link", { name: "Open Action" });
  await expect(scrollTarget).not.toBeInViewport();
  await page.evaluate(
    (link) =>
      (window as unknown as FrameTestWindow).mounted.scrollToElement!(link),
    link,
  );
  await expect(scrollTarget).toBeInViewport();

  // Move the paragraph and request boxes in the same turn as the DOM change.
  const changed = await page.evaluate(async (clipped) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const doc =
      document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
    doc.body.prepend(doc.getElementById("outside")!);
    const listed = await mounted.listElementBoundaries!([clipped]);
    return {
      listed: listed.map(({ element }) => element),
      instances: (await mounted.listInstanceBoundaries()).length,
    };
  }, clipped);
  expect(changed).toEqual({ listed: [clipped], instances: 1 });
});

test("a local element pick follows the activated target, consumes links, and ends on Escape", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "keyboard")!.key;
  await mountLocalFrame(page, fixture, undefined, undefined, true);
  const idOf = await listedIds(page);
  const keyboard = idOf("keyboard");
  const link = idOf("link");
  // The adapter is the host for this test, so set the pick and read its events directly.
  await page.evaluate(async () => {
    const { mounted } = window as unknown as FrameTestWindow;
    await mounted.pickElements!(true);
  });
  const frame = page.frameLocator("#frame");
  const button = frame.getByRole("button", { name: "Keyboard target" });
  await button.click({ button: "right" });
  await waitForFrameEvent(page, "click", () => button.press("Enter"));
  const linkText = frame.getByText("Open Action", { exact: true });
  await waitForFrameEvent(page, "click", () => linkText.click());
  await waitForFrameEvent(page, "pick-end", () =>
    page.keyboard.press("Escape"),
  );
  await expect(linkText).toBeVisible();
  const input = await page.evaluate(() =>
    (window as unknown as FrameTestWindow).frameEvents.filter(
      ({ type }) =>
        type === "click" ||
        type === "navigation" ||
        type === "canvas-key" ||
        type === "pick-end",
    ),
  );
  expect(input).toEqual([
    {
      type: "click",
      key,
      boxes: [expect.objectContaining({ width: expect.any(Number) })],
      element: keyboard,
    },
    { type: "click", key: null, boxes: [], element: link },
    { type: "pick-end", reason: "escape" },
  ]);

  await page.evaluate(async () => {
    const { mounted } = window as unknown as FrameTestWindow;
    await mounted.pickElements!(true);
    await mounted.pickElements!(false);
  });
  await waitForFrameEvent(page, "navigation", () => linkText.click());
  const pickEnds = await page.evaluate(
    () =>
      (window as unknown as FrameTestWindow).frameEvents.filter(
        ({ type }) => type === "pick-end",
      ).length,
  );
  expect(pickEnds).toBe(1);
});

async function boxesFor(page: Page, id: string) {
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))(id);
  return page.evaluate(async (element) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const [boundary] = await mounted.listElementBoundaries!([element]);
    return boundary!.boxes;
  }, element);
}

test("an overflow-clipped cover leaves both visible strips of the target", async ({
  page,
}) => {
  expect(await boxesFor(page, "partial-cover-target")).toEqual([
    { x: 260, y: 24, width: 50, height: 20 },
    { x: 340, y: 24, width: 20, height: 20 },
  ]);
});

test("transparent covers leave the target's whole visible box", async ({
  page,
}) => {
  expect(await boxesFor(page, "transparent-cover-target")).toEqual([
    { x: 260, y: 54, width: 100, height: 20 },
  ]);
});

for (const { cover, id, y } of [
  { cover: "a clip margin shows", id: "clip-margin-cover-target", y: 84 },
  { cover: "escapes an overflow box", id: "escaping-cover-target", y: 114 },
])
  test(`a cover that ${cover} cuts the target`, async ({ page }) => {
    expect(await boxesFor(page, id)).toEqual([
      { x: 260, y, width: 50, height: 20 },
    ]);
  });

test("a form keeps its box when its controls have the names of DOM methods", async ({
  page,
}) => {
  expect(await boxesFor(page, "named-controls")).toEqual([
    { x: 260, y: 174, width: 60, height: 20 },
  ]);
});

test("a cover below a short body cuts the target when the viewport takes the body's overflow", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))("body-cover-target");
  // The frame's page has no control that sets the overflow of its body.
  const boxes = await page.evaluate(async (element) => {
    const doc =
      document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
    doc.body.style.cssText = "height:30px;overflow:hidden";
    const cover = doc.getElementById("body-cover")!;
    cover.style.cssText =
      "position:relative;width:20px;height:20px;background:black";
    const { left, top } = cover.getBoundingClientRect();
    cover.style.left = `${310 - left}px`;
    cover.style.top = `${144 - top}px`;
    const { mounted } = window as unknown as FrameTestWindow;
    return (await mounted.listElementBoundaries!([element]))[0]!.boxes;
  }, element);
  expect(boxes).toEqual([{ x: 260, y: 144, width: 50, height: 20 }]);
});
