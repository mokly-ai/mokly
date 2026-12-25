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
    body: `<div id="scroller" style={{position:"absolute",left:20,top:20,width:140,height:60,overflow:"auto",borderBottom:"20px solid black",transform:"scale(2)",transformOrigin:"top left"}}>
      <div style={{height:65}} /><action.Component moklyInstance="target" label="Target" />
    </div>
    <p style={{position:"absolute",left:20,top:200,margin:0,fontSize:12,lineHeight:"12px"}}>
      <span style={{overflow:"hidden"}}>Lead <span id="inline-text" style={{display:"inline-block",width:60,height:30,verticalAlign:"top"}}>Visible text</span></span>
    </p>
    <div style={{position:"absolute",left:200,top:200,width:80,height:20,border:"10px solid transparent",overflow:"clip",overflowClipMargin:"border-box"}}>
      <action.Component moklyInstance="in-margin" label="In margin" />
    </div>
    <div style={{position:"absolute",left:200,top:20,width:80,height:20,border:"10px solid transparent",overflow:"hidden",overflowClipMargin:"border-box"}}>
      <div id="hidden-overflow" style={{width:6,height:20,marginLeft:-8}} />
    </div>
    <div style={{position:"absolute",left:200,top:60,width:80,height:20,border:"10px solid transparent",overflowX:"clip",overflowClipMargin:"border-box"}}>
      <div id="one-axis" style={{width:6,height:20,marginLeft:-8}} />
    </div>
    <div style={{position:"absolute",left:20,top:240,width:200,height:50}}>
      <div id="passed-scroller" style={{width:80,height:30,overflow:"auto"}}>
        <div style={{height:300}} />
        <action.Component moklyInstance="escaped" label="Escaped" />
      </div>
    </div>`,
    actionRender: `(props) => <div id={props.label === "Target" ? "target" : props.label} style={{
        Target: {width:60,height:10,background:"red"},
        "In margin": {width:6,height:20,marginLeft:-8,background:"red"},
        Escaped: {position:"absolute",left:10,top:40,width:6,height:10,background:"red"},
      }[props.label]} />`,
  });
});
test.afterAll(async () => fixture?.close());

test("a scaled scroller clips at its border and reveals the first box for both requests", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "target")!.key;
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))("target");
  // The host measures and scrolls the same target through both frame methods.
  const result = await page.evaluate(
    async ({ element, key }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const scroller = document
        .querySelector<HTMLIFrameElement>("#frame")!
        .contentDocument!.getElementById("scroller")!;
      async function measure() {
        const [boundary] = await mounted.listElementBoundaries!([element]);
        const instance = (await mounted.listInstanceBoundaries()).find(
          (item) => item.key === key,
        )!;
        return {
          element: boundary!.boxes,
          instance: instance.ranges.flatMap(({ boxes }) => boxes),
        };
      }
      const before = await measure();
      await mounted.scrollToElement!(element);
      const afterElement = {
        offset: scroller.scrollTop,
        boxes: await measure(),
      };
      scroller.scrollTop = 0;
      await mounted.scrollTo(key);
      const afterInstance = {
        offset: scroller.scrollTop,
        boxes: await measure(),
      };
      return { before, afterElement, afterInstance };
    },
    { element, key },
  );

  const visible = [{ x: 20, y: 120, width: 120, height: 20 }];
  const revealed = {
    offset: 15,
    boxes: { element: visible, instance: visible },
  };
  expect(result).toEqual({
    before: { element: [], instance: [] },
    afterElement: revealed,
    afterInstance: revealed,
  });
});

test("visible text keeps its full box inside an inline overflow span", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  await expect(
    page.frameLocator("#frame").getByText("Visible text"),
  ).toBeVisible();
  const element = (await listedIds(page))("inline-text");
  // The host compares the visible box with the element's full border box.
  const { boxes, model } = await page.evaluate(async (element) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const [boundary] = await mounted.listElementBoundaries!([element]);
    return {
      boxes: boundary!.boxes,
      model: await mounted.elementBoxModel!(element),
    };
  }, element);
  expect(model?.box).toMatchObject({ width: 60, height: 30 });
  expect(boxes).toEqual([model!.box]);
});

test("a target in the clip margin of its box keeps its visible box", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "in-margin")!.key;
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))("In margin");
  // The host reads the same target through both frame lists.
  const boxes = await page.evaluate(
    async ({ element, key }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const [boundary] = await mounted.listElementBoundaries!([element]);
      const instance = (await mounted.listInstanceBoundaries()).find(
        (item) => item.key === key,
      )!;
      return [boundary!.boxes, instance.ranges.flatMap(({ boxes }) => boxes)];
    },
    { element, key },
  );
  const visible = [{ x: 202, y: 210, width: 6, height: 20 }];
  expect(boxes).toEqual([visible, visible]);
});

test("a clip margin adds nothing to hidden overflow or to a clip on one axis", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const idOf = await listedIds(page);
  // The host reads both targets, which lie in the borders of their boxes.
  const boxes = await page.evaluate(
    async (elements) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const listed = await mounted.listElementBoundaries!(elements);
      return listed.map(({ boxes }) => boxes);
    },
    [idOf("hidden-overflow"), idOf("one-axis")],
  );
  expect(boxes).toEqual([[], []]);
});

test("a scroll request leaves a scroller that does not hold the target in CSS", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "escaped")!.key;
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))("Escaped");
  // The host scrolls to the same target through both frame methods.
  const offsets = await page.evaluate(
    async ({ element, key }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const scroller = document
        .querySelector<HTMLIFrameElement>("#frame")!
        .contentDocument!.getElementById("passed-scroller")!;
      await mounted.scrollToElement!(element);
      const afterElement = scroller.scrollTop;
      scroller.scrollTop = 0;
      await mounted.scrollTo(key);
      return [afterElement, scroller.scrollTop];
    },
    { element, key },
  );
  expect(offsets).toEqual([0, 0]);
});

test("a scroll request scrolls the box where the instance ends when that box holds its first box", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "target")!.key;
  await mountLocalFrame(page, fixture);
  // The end marker moves into a new scroller, as a script of a page can do.
  const offset = await page.evaluate(async (key) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const doc =
      document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
    const target = doc.getElementById("target")!;
    const end = target.nextSibling!;
    const inner = doc.createElement("div");
    inner.style.cssText = "width:60px;height:30px;overflow:auto";
    target.before(inner);
    inner.append(target, end);
    target.style.marginTop = "100px";
    await mounted.scrollTo(key);
    return inner.scrollTop;
  }, key);
  expect(offset).toBe(80);
});
