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

/** The DOM properties that the frame code reads on a node of a page. */
const PROPERTIES = [
  "childNodes",
  "clientHeight",
  "clientLeft",
  "clientTop",
  "clientWidth",
  "firstChild",
  "isContentEditable",
  "localName",
  "namespaceURI",
  "nextSibling",
  "nodeType",
  "offsetHeight",
  "offsetWidth",
  "ownerDocument",
  "parentElement",
];

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div id="behind" style={{position:"fixed",left:4,top:24,width:120,height:40,background:"blue"}} />
      <action.Component moklyInstance="search" label="search" />`,
    actionRender: `() => <form id="search" tabIndex={0} aria-label="Search" style={{position:"fixed",left:24,top:24,width:100,height:40,overflow:"auto",clipPath:"inset(0)",background:"red"}}>
      ${[...METHODS, ...PROPERTIES].map((name) => `<input type="hidden" name="${name}" />`).join("")}
      <div style={{height:200,marginLeft:60}} />
      <div id="last" style={{height:20}} />
      <div style={{position:"fixed",left:84,top:24,width:40,height:40,background:"black"}} />
    </form>`,
  });
});
test.afterAll(async () => fixture?.close());

test("a form whose controls have the names of DOM members measures and scrolls", async ({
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

test("a form whose controls have the names of DOM members reports its clicks, keys, and focus", async ({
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

test("a form whose controls have the names of DOM properties reads as one with other names", async ({
  page,
}) => {
  await using nested = await nestedForm();
  await mountLocalFrame(page, nested, undefined, undefined, true);
  const [plain, hidden] = await page.evaluate(
    async ({ keys, names }) => {
      const { frameEvents, mounted } = window as unknown as FrameTestWindow;
      const doc =
        document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
      const [form, unpositioned] = [...doc.querySelectorAll("form")] as [
        HTMLFormElement,
        HTMLFormElement,
      ];
      const inputs = [...doc.querySelectorAll("input")];
      await mounted.canvasKeys!(["k"]);
      const read = async () => {
        form.scrollTo(0, 0);
        unpositioned.scrollTo(0, 0);
        const { layers } = await mounted.listElements!();
        const elements = layers.map(({ element }) => element);
        const boundaries = await mounted.listInstanceBoundaries();
        const boxes = await mounted.listElementBoundaries!(elements);
        const models = await Promise.all([
          ...keys.map((key) => mounted.boxModel!(key)),
          ...elements.map((element) => mounted.elementBoxModel!(element)),
        ]);
        const content = await mounted.contentBox!();
        frameEvents.length = 0;
        form.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        form.dispatchEvent(
          new KeyboardEvent("keydown", { key: "k", bubbles: true }),
        );
        const events = frameEvents.filter(({ type }) =>
          ["click", "canvas-key"].includes(type),
        );
        await mounted.scrollTo(keys[1]!);
        await mounted.scrollToElement!(elements.at(-1)!);
        return {
          layers,
          boundaries,
          boxes,
          models,
          content,
          events,
          scrolls: [form.scrollTop, unpositioned.scrollTop],
        };
      };
      const plain = await read();
      // A control can also have the members of the node that its name hides.
      inputs.forEach((input, index) =>
        Object.assign(input, {
          name: names[index],
          scrollingElement: input.form,
        }),
      );
      return [plain, await read()];
    },
    {
      keys: ["outer", "inner"].map(
        (name) => nested.usage.instances.find(({ id }) => id === name)!.key,
      ),
      names: [...PROPERTIES, "ownerDocument"],
    },
  );
  expect(plain!.events.map(({ type }) => type)).toEqual([
    "click",
    "canvas-key",
  ]);
  expect(plain!.scrolls).toEqual([expect.any(Number), 0]);
  expect(plain!.scrolls[0]).toBeGreaterThan(0);
  // The label stands outside the form that does not hold it.
  expect(plain!.boxes.at(-1)!.boxes).toHaveLength(1);
  expect(hidden).toEqual(plain);
});

/**
 * A scaled form that scrolls, clips, and holds a component, and a form without
 * a position, whose label stands outside it.
 */
async function nestedForm() {
  const nested = await crossOriginFixture({
    body: `<pane.Component moklyInstance="outer"><form tabIndex={0} style={{position:"absolute",left:24,top:24,width:120,height:40,border:"3px solid",overflow:"auto",clipPath:"inset(calc(1% + 1px))",transform:"scale(1.5)",transformOrigin:"0 0"}}>
      Text ${PROPERTIES.map((_, index) => `<input type="hidden" name="field-${index}" />`).join("")}
      <div style={{height:200}} />
      <action.Component moklyInstance="inner" label="inner" />
    </form></pane.Component>
    <div style={{position:"absolute",left:24,top:200}}><form style={{width:50,height:20,overflow:"hidden"}}>
      <input type="hidden" name="field" /><div style={{height:200}} /><b style={{position:"absolute",left:100,top:60,width:40,height:14}} />
    </form></div>`,
  });
  return { ...nested, [Symbol.asyncDispose]: () => nested.close() };
}
