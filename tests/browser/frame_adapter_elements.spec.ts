import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { builtMap, numberFor } from "./same_origin_element_map.js";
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

test("a cross-origin mount checks its published map and measures its numbered elements", async ({
  page,
  request,
}) => {
  const map = await builtMap(request, fixture);
  const { count, tagChecksum } = map;
  const measured = numberFor(map, "measured");
  const hidden = numberFor(map, "hidden");
  await mountCrossFrame(page, fixture);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as FrameTestWindow).wire.find(
          (message) => message.type === "ready",
        )?.version,
    ),
  ).toBe(6);

  // This fixture acts as an embedding host and calls the mounted frame API.
  const results = await awaitViewerWork(
    page,
    ({ count, tagChecksum, measured, hidden }) =>
      window.holdViewerWork(
        (async () => {
          const { mounted } = window as unknown as FrameTestWindow;
          const unchecked = await mounted.listElementBoundaries!([
            measured,
          ]).then(
            () => null,
            (error: { code: string }) => error.code,
          );
          const mismatch = await mounted.checkElements!({
            count: count + 1,
            tagChecksum,
          }).then(
            () => null,
            (error: { code: string }) => error.code,
          );
          await mounted.checkElements!({ count, tagChecksum });
          return {
            unchecked,
            mismatch,
            boundaries: await mounted.listElementBoundaries!([
              hidden,
              measured,
            ]),
            boxModel: await mounted.elementBoxModel!(measured),
            hiddenModel: await mounted.elementBoxModel!(hidden),
          };
        })(),
      ),
    { count, tagChecksum, measured, hidden },
  );
  const box = { x: 20, y: 30, width: 120, height: 40 };
  expect(results).toEqual({
    unchecked: "invalid-boundary",
    mismatch: "invalid-boundary",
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
  request,
}) => {
  const map = await builtMap(request, fixture);
  const { count, tagChecksum } = map;
  const element = numberFor(map, "scroll-target");
  await mountCrossFrame(page, fixture);
  const target = page
    .frameLocator("#frame")
    .getByRole("button", { name: "Scroll target" });
  await expect(target).not.toBeInViewport();
  // Scroll by element number through the embedding host's API.
  expect(
    await awaitViewerWork(
      page,
      ({ check, element }) =>
        window.holdViewerWork(
          (async () => {
            const { mounted } = window as unknown as FrameTestWindow;
            await mounted.checkElements!(check);
            await mounted.scrollToElement!(element);
          })(),
        ),
      { check: { count, tagChecksum }, element },
    ),
  ).toBeUndefined();
  await expect(target).toBeInViewport();
});

test("cross-origin hover and click name elements and an element pick stops a link", async ({
  page,
  request,
}) => {
  const map = await builtMap(request, fixture);
  const { count, tagChecksum } = map;
  const element = numberFor(map, "pick-target");
  const inside = numberFor(map, "instance-element");
  const key = fixture.usage.instances[0]!.key;
  await mountCrossFrame(page, fixture, undefined, undefined, true);
  // Arm the host's pick before interacting with the separate frame.
  expect(
    await awaitViewerWork(
      page,
      (check) =>
        window.holdViewerWork(
          (async () => {
            const { mounted } = window as unknown as FrameTestWindow;
            await mounted.checkElements!(check);
            await mounted.pickElements!(true);
          })(),
        ),
      { count, tagChecksum },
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
  request,
}) => {
  const { count, tagChecksum } = await builtMap(request, fixture);
  await mountCrossFrame(page, fixture);
  const frame = page.frameLocator("#frame");
  const link = frame.getByRole("link", { name: "Open Action" });
  const destination = await link.evaluate(
    (node: HTMLAnchorElement) => node.href,
  );

  // The fixture acts as a host and follows logical navigation from the adapter.
  await awaitViewerWork(
    page,
    ({ check, destination }) =>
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
          await mounted.checkElements!(check);
          await mounted.pickElements!(true);
          await mounted.updateUsage!({ status: "unavailable" });
        })(),
      ),
    { check: { count, tagChecksum }, destination },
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
