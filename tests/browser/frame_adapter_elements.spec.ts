import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { listedIds } from "./frame_layer_ids.js";
import { awaitViewerWork } from "./viewer_work.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div id="measured" style={{position:"fixed",left:20,top:30,boxSizing:"border-box",width:120,height:40,border:"2px solid",padding:"6px 12px"}} />
      <div id="hidden" hidden />
      <div style={{position:"absolute",left:10,top:120,width:140,height:60,overflow:"auto"}}>
        <div style={{height:180}} />
        <button id="scroll-target">Scroll target</button>
      </div>
      <section style={{position:"absolute",left:200,top:30}}>
        <action.Component label="Inspect button" />
        <MockLink to="action"><span id="pick-target">Open Action</span></MockLink>
      </section>`,
    actionRender:
      '(props) => <button id="instance-element">{props.label}</button>',
  });
});
test.afterAll(async () => fixture?.close());

test("a cross-origin mount lists its layers and measures its elements by session id", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as FrameTestWindow).wire.find(
          (message) => message.type === "ready",
        )?.version,
    ),
  ).toBe(10);
  const idOf = await listedIds(page);
  const measured = idOf("measured");
  const hidden = idOf("hidden");

  // This fixture acts as an embedding host and calls the mounted frame API.
  const results = await awaitViewerWork(
    page,
    ({ measured, hidden }) =>
      window.holdViewerWork(
        (async () => {
          const { mounted } = window as unknown as FrameTestWindow;
          return {
            boundaries: await mounted.listElementBoundaries!([
              hidden,
              measured,
            ]),
            boxModel: await mounted.elementBoxModel!(measured),
            hiddenModel: await mounted.elementBoxModel!(hidden),
          };
        })(),
      ),
    { measured, hidden },
  );
  const box = { x: 20, y: 30, width: 120, height: 40 };
  expect(results).toEqual({
    boundaries: [
      { element: measured, boxes: [box] },
      { element: hidden, boxes: [] },
    ],
    boxModel: {
      box,
      border: { top: 2, right: 2, bottom: 2, left: 2 },
      padding: { top: 6, right: 12, bottom: 6, left: 12 },
    },
    hiddenModel: null,
  });
});

test("a cross-origin scroll reveals an element inside the document's scroll container", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const element = (await listedIds(page))("scroll-target");
  const target = page
    .frameLocator("#frame")
    .getByRole("button", { name: "Scroll target" });
  await expect(target).not.toBeInViewport();
  // Scroll by session id through the embedding host's API.
  expect(
    await awaitViewerWork(
      page,
      (element) =>
        window.holdViewerWork(
          (async () => {
            const { mounted } = window as unknown as FrameTestWindow;
            await mounted.scrollToElement!(element);
          })(),
        ),
      element,
    ),
  ).toBeUndefined();
  await expect(target).toBeInViewport();
});

test("cross-origin hover and click name elements and an element pick stops a link", async ({
  page,
}) => {
  const key = fixture.usage.instances[0]!.key;
  await mountCrossFrame(page, fixture, undefined, undefined, true);
  const idOf = await listedIds(page);
  const element = idOf("pick-target");
  const inside = idOf("instance-element");
  // Arm the host's pick before interacting with the separate frame.
  expect(
    await awaitViewerWork(page, () =>
      window.holdViewerWork(
        (async () => {
          const { mounted } = window as unknown as FrameTestWindow;
          await mounted.pickElements!(true);
        })(),
      ),
    ),
  ).toBeUndefined();
  const events = () =>
    page.evaluate(() => (window as unknown as FrameTestWindow).frameEvents);
  const frame = page.frameLocator("#frame");
  const button = frame.getByRole("button", { name: "Inspect button" });
  await waitForFrameEvent(page, "hover", () => button.hover());
  expect(await events()).toContainEqual({
    type: "hover",
    key,
    boxes: [expect.objectContaining({ width: expect.any(Number) })],
    element: inside,
  });

  const link = frame.getByText("Open Action", { exact: true });
  await waitForFrameEvent(page, "hover", () => link.hover());
  expect(await events()).toContainEqual({
    type: "hover",
    key: null,
    boxes: [],
    element,
  });
  await waitForFrameEvent(page, "click", () => link.click());
  await expect(link).toBeVisible();
  await waitForFrameEvent(page, "pick-end", () =>
    page.keyboard.press("Escape"),
  );
  expect(
    (await events()).filter(
      ({ type }) =>
        type === "click" ||
        type === "pick-end" ||
        type === "navigation" ||
        type === "canvas-key",
    ),
  ).toEqual([
    { type: "click", key: null, boxes: [], element },
    { type: "pick-end", reason: "escape" },
  ]);
  await waitForFrameEvent(page, "navigation", () => link.click());
});

test("an unavailable usage update ends the cross-origin element pick and restores link navigation", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const frame = page.frameLocator("#frame");
  const link = frame.getByRole("link", { name: "Open Action" });
  const destination = await link.evaluate(
    (node: HTMLAnchorElement) => node.href,
  );

  // The fixture acts as a host and follows logical navigation from the adapter.
  await awaitViewerWork(
    page,
    (destination) =>
      window.holdViewerWork(
        (async () => {
          const { mounted } = window as unknown as FrameTestWindow;
          mounted.subscribe((event) => {
            if (
              event.type === "navigation" &&
              event.navigation.screenPath === "action"
            )
              document.querySelector<HTMLIFrameElement>("#frame")!.src =
                destination;
          });
          await mounted.pickElements!(true);
          await mounted.updateUsage!({ status: "unavailable" });
        })(),
      ),
    destination,
  );

  await link.click();
  await expect(
    frame.getByRole("button", { name: "Continue", exact: true }),
  ).toBeVisible();
  const events = await page.evaluate(
    () => (window as unknown as FrameTestWindow).frameEvents,
  );
  expect(events.filter(({ type }) => type === "pick-end")).toEqual([]);
});
