import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";

/** The element of the page that the test replaces with the named images. */
const PLACE = '<i id="names"></i>';

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<pane.Component moklyInstance="outer" />
      <i id="names" />
      <a id="external" href="https://example.com/a" style={{position:"absolute",left:200,top:10,width:60,height:20}}>Out</a>
      <div style={{position:"absolute",left:100,top:100,width:60,height:40,background:"blue"}} />
      <div style={{height:900}} />
      <action.Component moklyInstance="last" label="Last" />`,
    paneRender: `() => <section style={{position:"absolute",left:20,top:60,width:120,height:80,overflow:"auto",clipPath:"inset(1px)"}}>
      Text <div style={{height:200}} /><action.Component moklyInstance="inner" label="Inner" />
    </section>`,
  });
});
test.afterAll(async () => fixture?.close());

for (const adapter of ["same-origin", "message"] as const)
  test(`a page that names images after each member of its document reads as one with other names through the ${adapter} adapter`, async ({
    page,
  }) => {
    await page.goto(fixture.host.url);
    const names = await page.evaluate(() => {
      const found = new Set<string>();
      let from: object = document;
      while ((from = Object.getPrototypeOf(from) as object))
        for (const name of Object.getOwnPropertyNames(from)) found.add(name);
      return [...found];
    });
    expect(names).toContain("addEventListener");
    const mount = adapter === "message" ? mountCrossFrame : mountLocalFrame;
    let images: readonly string[] = [];
    let served: readonly string[] = [];
    await page.route(/\/home\/index\.mobile\.html/, async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      expect(html).toContain(PLACE);
      served = images;
      await route.fulfill({
        response,
        body: html.replace(
          PLACE,
          images.map((name) => `<img name="${name}" alt="" hidden>`).join(""),
        ),
      });
    });
    const read = async (named: readonly string[]) => {
      images = named;
      await mount(page, fixture, undefined, undefined, true);
      expect(served).toBe(named);
      return readFrame(page);
    };
    const plain = await read(names.map((_, index) => `image-${index}`));
    expect(await read(names)).toEqual(plain);
    if (adapter === "same-origin")
      expect(
        await page.evaluate(
          () =>
            document.querySelector<HTMLIFrameElement>("#frame")!
              .contentDocument!.body.localName,
        ),
      ).toBe("img");
  });

/** What the mounted adapter gives a host for one page, and its input events. */
async function readFrame(page: Page) {
  const frame = (await page.locator("#frame").boundingBox())!;
  const keyOf = (id: string) =>
    fixture.usage.instances.find((instance) => instance.id === id)!.key;
  const inner = keyOf("inner");
  const measured = await page.evaluate(
    async ({ inner, last }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      await mounted.canvasKeys!(["k"]);
      const { layers, places } = await mounted.listElements!();
      const elements = layers.map(({ element }) => element);
      const before = await mounted.listInstanceBoundaries();
      const content = await mounted.contentBox!();
      const models = await Promise.all(
        [inner, last].map((key) => mounted.boxModel!(key)),
      );
      await mounted.scrollTo(last);
      const low = await mounted.listInstanceBoundaries();
      await mounted.scrollToElement!(elements[0]!);
      await mounted.scrollTo(inner);
      return {
        layers,
        places,
        boundaries: [before, low, await mounted.listInstanceBoundaries()],
        boxes: await mounted.listElementBoundaries!(elements),
        content,
        models,
      };
    },
    { inner, last: keyOf("last") },
  );
  const box = measured.boundaries[2]!.find(
    ({ key }) => key === inner,
  )!.ranges.flatMap(({ boxes }) => boxes)[0]!;
  const x = box.x + 5;
  const y = box.y + 5;
  /** The last event of a type, when it has these fields. */
  const reported = async (type: string, fields: Record<string, unknown> = {}) =>
    (
      await page.waitForFunction(
        ({ type, fields }) => {
          const event = (
            window as unknown as FrameTestWindow
          ).frameEvents.findLast((event) => event.type === type);
          return (
            event &&
            Object.entries(fields).every(
              ([name, value]) => Reflect.get(event, name) === value,
            ) &&
            event
          );
        },
        { type, fields },
        { timeout: 10_000 },
      )
    ).jsonValue();
  await page.mouse.move(frame.x + x, frame.y + y);
  const hover = await reported("hover", { key: inner });
  const pointer = await reported("canvas-pointer", { x });
  await page.mouse.click(frame.x + x, frame.y + y);
  const click = await reported("click", { key: inner });
  const focus = await reported("canvas-focus", { visible: false });
  await page.keyboard.press("k");
  const key = await reported("canvas-key");
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 40);
  await page.keyboard.up("Control");
  const wheel = await reported("canvas-wheel");
  await page.keyboard.press("Tab");
  const tab = await reported("canvas-focus", { visible: true });
  await page.mouse.click(frame.x + 210, frame.y + 15);
  const link = await reported("external-link");
  return {
    ...measured,
    events: { hover, pointer, click, focus, key, wheel, tab, link },
  };
}
