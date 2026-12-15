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
    </p>`,
    actionRender:
      '() => <div id="target" style={{width:60,height:10,background:"red"}} />',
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
