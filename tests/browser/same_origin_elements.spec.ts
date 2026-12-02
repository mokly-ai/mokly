import assert from "node:assert/strict";

import { expect, type APIRequestContext } from "@playwright/test";

import type { ElementMapV1 } from "@mokly/model";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";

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
      </div>`,
    actionRender: '(props) => <button id="keyboard">{props.label}</button>',
  });
});
test.afterAll(async () => fixture?.close());

async function builtMap(request: APIRequestContext): Promise<ElementMapV1> {
  const view = fixture.index.screens
    .find(({ path }) => path === "home")
    ?.views.find(
      ({ viewport, colorScheme }) =>
        viewport === "mobile" && colorScheme === "light",
    );
  assert.ok(view);
  const response = await request.get(
    `${fixture.host.url}/mokly-viewer/elements/${view.documentKey}.json`,
  );
  expect(response.ok()).toBe(true);
  const map: unknown = await response.json();
  expect(map).toMatchObject({ schemaVersion: 1 });
  return map as ElementMapV1;
}

function numberFor(map: ElementMapV1, id: string): number {
  const element = map.rows.findIndex(
    (row) => row[4] !== null && map.strings[row[4]] === id,
  );
  assert.ok(element >= 0, id);
  return element;
}

test("a same-origin mount checks a built map, measures its elements, and rejects a changed tag order", async ({
  page,
  request,
}) => {
  const map = await builtMap(request);
  const { count, tagChecksum } = map;
  const clipped = numberFor(map, "clipped");
  const wrapped = numberFor(map, "wrapped");
  const hidden = numberFor(map, "hidden");
  const link = numberFor(map, "link");
  await mountLocalFrame(page, fixture);
  // The test host calls the adapter without drawing measurements in the frame.
  const measured = await page.evaluate(
    async ({ count, tagChecksum, clipped, wrapped, hidden }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      await mounted.checkElements!({ count, tagChecksum });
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
    { count, tagChecksum, clipped, wrapped, hidden },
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
    const failure = await mounted.listElementBoundaries!([clipped]).then(
      () => null,
      (error: { code: string }) => error.code,
    );
    return {
      failure,
      instances: (await mounted.listInstanceBoundaries()).length,
    };
  }, clipped);
  expect(changed).toEqual({ failure: "invalid-boundary", instances: 1 });
});

test("a local element pick follows the activated target, consumes links, and ends on Escape", async ({
  page,
  request,
}) => {
  const map = await builtMap(request);
  const { count, tagChecksum } = map;
  const keyboard = numberFor(map, "keyboard");
  const link = numberFor(map, "link");
  const key = fixture.usage.instances.find(({ id }) => id === "keyboard")!.key;
  await mountLocalFrame(page, fixture, undefined, undefined, true);
  // The adapter is the host for this test, so set the pick and read its events directly.
  await page.evaluate(
    async (check) => {
      const { mounted } = window as unknown as FrameTestWindow;
      await mounted.checkElements!(check);
      await mounted.pickElements!(true);
    },
    { count, tagChecksum },
  );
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
