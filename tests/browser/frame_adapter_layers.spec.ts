import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { awaitViewerWork } from "./viewer_work.js";

/** The own-text digests of "", "Measured", and "Visible", from FNV-1a. */
const EMPTY = 2166136261;
const MEASURED = 1772666497;
const VISIBLE = 1495943489;

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div id="measured" style={{position:"fixed",left:20,top:30,boxSizing:"border-box",width:120,height:40,border:"2px solid",padding:"6px 12px"}}>Measured</div>
      <action.Component moklyInstance="visible" label="Visible" />
      <action.Component moklyInstance="hidden" label="Hidden" hidden />`,
  });
});
test.afterAll(async () => fixture?.close());

/** The region id of the instance with this id in the fixture's usage. */
function regionOf(id: string): string {
  const key = fixture.usage.instances.find(
    (instance) => instance.id === id,
  )!.key;
  return fixture.usage.ranges.find(
    ({ target }) => target.kind === "instance" && target.instanceKey === key,
  )!.id;
}

const listLayers = (page: Parameters<typeof mountCrossFrame>[0]) =>
  awaitViewerWork(page, () =>
    window.holdViewerWork(
      (window as unknown as FrameTestWindow).mounted.listElements!(),
    ),
  );

test("a cross-origin mount lists element layers, measures one by session id, and names it on hover", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const { layers, places } = await listLayers(page);
  const [main, measured, button] = layers.map(({ element }) => element);
  const html = { namespace: "html", id: null, className: null };
  expect({ layers, places }).toEqual({
    layers: [
      {
        ...html,
        element: main,
        tag: "main",
        parent: null,
        region: null,
        text: EMPTY,
      },
      {
        ...html,
        element: measured,
        tag: "div",
        parent: main,
        region: null,
        id: "measured",
        text: MEASURED,
      },
      {
        ...html,
        element: button,
        tag: "button",
        parent: main,
        region: regionOf("visible"),
        text: VISIBLE,
      },
    ],
    places: [{ region: regionOf("hidden"), parent: main, position: 2 }],
  });
  expect(
    await awaitViewerWork(
      page,
      (element) =>
        window.holdViewerWork(
          (window as unknown as FrameTestWindow).mounted.elementBoxModel!(
            element,
          ),
        ),
      measured!,
    ),
  ).toEqual({
    box: { x: 20, y: 30, width: 120, height: 40 },
    border: { top: 2, right: 2, bottom: 2, left: 2 },
    padding: { top: 6, right: 12, bottom: 6, left: 12 },
  });

  const frame = page.frameLocator("#frame");
  await waitForFrameEvent(page, "hover", () =>
    frame.getByRole("button", { name: "Visible" }).hover(),
  );
  const events = await page.evaluate(
    () => (window as unknown as FrameTestWindow).frameEvents,
  );
  expect(events.filter(({ type }) => type === "hover").at(-1)).toMatchObject({
    element: button,
  });
});

test("a region that a page script moves into a template keeps the place of the template", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const before = await listLayers(page);
  const hidden = regionOf("hidden");
  // The page moves the empty region's markers into a new template, whose
  // children stay in the tree, and the frame reports the change.
  await waitForFrameEvent(page, "layers", () =>
    page
      .frameLocator("#frame")
      .locator("main")
      .evaluate((main, region) => {
        const markers = [...main.childNodes].filter(
          (node) =>
            node.nodeType === 8 &&
            (node as Comment).data.includes(`id="${region}"`),
        );
        const template = document.createElement("template");
        markers[0]!.before(template);
        template.append(...markers);
      }, hidden),
  );
  const after = await listLayers(page);
  expect(after).toEqual(before);
});
