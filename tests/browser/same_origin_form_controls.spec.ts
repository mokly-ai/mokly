import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

/** The DOM methods that the frame code calls on an element of a page. */
const METHODS = [
  "checkVisibility",
  "closest",
  "contains",
  "getAttribute",
  "getBoundingClientRect",
  "getClientRects",
  "matches",
  "scrollBy",
];

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div id="behind" style={{position:"fixed",left:4,top:24,width:120,height:40,background:"blue"}} />
      <action.Component moklyInstance="search" label="search" />`,
    actionRender: `() => <form id="search" tabIndex={0} aria-label="Search" style={{position:"fixed",left:24,top:24,width:100,height:40,overflow:"auto",clipPath:"inset(0)",background:"red"}}>
      ${METHODS.map((name) => `<input type="hidden" name="${name}" />`).join("")}
      <div style={{height:200,marginLeft:60}} />
      <div id="last" style={{height:20}} />
      <div style={{position:"fixed",left:84,top:24,width:40,height:40,background:"black"}} />
    </form>`,
  });
});
test.afterAll(async () => fixture?.close());

test("a form whose controls have the names of DOM methods measures and scrolls", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "search")!.key;
  await mountLocalFrame(page, fixture);
  const idOf = await listedIds(page);
  // Read what the adapter sends to a host for the form.
  const measured = await page.evaluate(
    async ({ behind, form, key, last }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const [instance] = await mounted.listInstanceBoundaries();
      const listed = await mounted.listElementBoundaries!([behind, form]);
      const model = await mounted.boxModel!(key);
      await mounted.scrollTo(key);
      await mounted.scrollToElement!(form);
      await mounted.scrollToElement!(last);
      const [scrolled] = await mounted.listElementBoundaries!([last]);
      return {
        elements: listed.map(({ boxes }) => boxes),
        instance: instance!.ranges.flatMap(({ boxes }) => boxes),
        model: model!.box,
        scrolled: scrolled!.boxes,
      };
    },
    {
      behind: idOf("behind"),
      form: idOf("search"),
      key,
      last: idOf("last"),
    },
  );
  const box = { x: 24, y: 24, width: 100, height: 40 };
  expect(measured).toEqual({
    elements: [[{ x: 4, y: 24, width: 20, height: 40 }], [box]],
    instance: [box],
    model: box,
    scrolled: [{ x: 24, y: 44, width: 60, height: 20 }],
  });
});

test("a form whose controls have the names of DOM methods reports its clicks, keys, and focus", async ({
  page,
}) => {
  const key = fixture.usage.instances.find(({ id }) => id === "search")!.key;
  await mountLocalFrame(page, fixture, undefined, undefined, true);
  // The adapter is the host for this test, so give it the shell's keys.
  await page.evaluate(() =>
    (window as unknown as FrameTestWindow).mounted.canvasKeys!(["Enter", "k"]),
  );
  // The locators of Playwright also call the methods that these names hide.
  const frame = (await page.locator("#frame").boundingBox())!;
  await waitForFrameEvent(page, "canvas-focus", () =>
    waitForFrameEvent(page, "click", () =>
      page.mouse.click(frame.x + 34, frame.y + 44),
    ),
  );
  await waitForFrameEvent(page, "canvas-key", () =>
    page.keyboard.press("Enter"),
  );
  // A form with the role of a control keeps Enter for itself.
  await page.evaluate(() =>
    document
      .querySelector<HTMLIFrameElement>("#frame")!
      .contentDocument!.activeElement!.setAttribute("role", "button"),
  );
  await waitForFrameEvent(page, "canvas-key", async () => {
    await page.keyboard.press("Enter");
    await page.keyboard.press("k");
  });
  // The focus report waits for an animation frame, so it has no fixed place.
  const events = await page.evaluate(() => {
    const { frameEvents } = window as unknown as FrameTestWindow;
    return ["canvas-focus", "click", "canvas-key"].map((name) =>
      frameEvents.filter(({ type }) => type === name),
    );
  });
  expect(events).toEqual([
    [{ type: "canvas-focus", visible: false }],
    [expect.objectContaining({ type: "click", key })],
    [
      expect.objectContaining({ type: "canvas-key", key: "Enter" }),
      expect.objectContaining({ type: "canvas-key", key: "k" }),
    ],
  ]);
});
