import { expect } from "@playwright/test";

import type * as FrameUsage from "../../packages/frame/src/adapters/frame_usage.js";
import type * as DomMethods from "../../packages/frame/src/dom_methods.js";
import type * as Inspection from "../../packages/frame/src/probe/inspection.js";
import type { BrowserUsage } from "../../packages/viewer/tests/browser_documents.js";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: '<div id="outer" style={{width:80,height:40,overflow:"hidden"}}><div id="inner" style={{width:60,height:30,overflow:"auto"}}><action.Component label="" /></div></div>',
    actionRender:
      '() => <button id="target" style={{position:"fixed",left:200,top:150,width:160,height:40}} />',
  });
});
test.afterAll(async () => fixture?.close());

for (const transport of ["same-origin", "postMessage"] as const) {
  for (const layout of [
    "viewport-fixed",
    "fixed-text",
    "transformed",
    "inner-scroll",
    "absolute-escape",
    "body-overflow",
    "body-below-scrolling-root",
    "body-with-containment",
    "inline-transform",
  ] as const) {
    test(`${transport} clips ${layout} against its real containing block`, async ({
      page,
    }) => {
      if (transport === "postMessage") await mountCrossFrame(page, fixture);
      else await mountLocalFrame(page, fixture);
      const child = page
        .frames()
        .find((frame) =>
          frame
            .url()
            .includes("/static/mokly-generated/home/index.mobile.html"),
        )!;
      const expected = await child.evaluate((layout) => {
        const outer = document.querySelector<HTMLElement>("#outer")!;
        const inner = document.querySelector<HTMLElement>("#inner")!;
        const target = document.querySelector<HTMLElement>("#target")!;
        let clip: HTMLElement | undefined;
        if (layout === "fixed-text") target.textContent = "Fixed text";
        if (layout === "absolute-escape") target.style.position = "absolute";
        if (layout.startsWith("body-")) {
          document.body.style.cssText = "height:30px;overflow:hidden";
          outer.style.cssText = inner.style.cssText = "";
          target.style.cssText =
            "display:block;position:relative;top:10px;width:160px;height:40px";
        }
        if (layout === "body-below-scrolling-root") {
          document.documentElement.style.overflow = "auto";
          clip = document.body;
        }
        if (layout === "body-with-containment") {
          document.body.style.contain = "layout";
          clip = document.body;
        }
        if (layout === "inline-transform")
          inner.style.cssText = "display:inline;transform:translateX(0)";
        if (layout === "transformed") {
          outer.style.cssText =
            "position:absolute;left:40px;top:60px;transform:translateX(20px);width:80px;height:60px;overflow:hidden";
          inner.style.cssText = "width:30px;height:10px;overflow:hidden";
          target.style.left = "20px";
          target.style.top = "20px";
          target.textContent = "Fixed text";
          clip = outer;
        }
        if (layout === "inner-scroll") {
          inner.style.cssText =
            "position:fixed;left:120px;top:140px;width:80px;height:50px;overflow:auto";
          target.style.cssText =
            "display:block;margin-top:80px;width:160px;height:40px";
          target.textContent = "Scrolled text";
          inner.scrollTop = 70;
          clip = inner;
        }
        const rect = target.getBoundingClientRect();
        const bounds = clip?.getBoundingClientRect();
        const x = Math.max(rect.left, bounds?.left ?? 0);
        const y = Math.max(rect.top, bounds?.top ?? 0);
        const right = Math.min(rect.right, bounds?.right ?? innerWidth);
        const bottom = Math.min(rect.bottom, bounds?.bottom ?? innerHeight);
        return { x, y, width: right - x, height: bottom - y };
      }, layout);
      const key = fixture.usage.instances.find(
        ({ id }) => id === "action",
      )!.key;
      const boxes = await page.evaluate(async (key) => {
        const boundaries = await (
          window as unknown as FrameTestWindow
        ).mounted.listInstanceBoundaries();
        return boundaries
          .find((item) => item.key === key)!
          .ranges.flatMap((range) => range.boxes);
      }, key);
      expect(boxes).toEqual([expected]);
      if (transport === "same-origin") {
        const local = await page.evaluate(
          async ({ usageJson, key }) => {
            const { inspection, frameUsage, pageDocument } = (await import(
              `${location.origin}/test-adapters.js`
            )) as typeof Inspection & typeof FrameUsage & typeof DomMethods;
            const frame = document.querySelector<HTMLIFrameElement>("#frame")!;
            const reader = inspection(
              pageDocument(frame.contentDocument!),
              frameUsage(JSON.parse(usageJson) as BrowserUsage),
            );
            return reader
              .__list()
              .filter((boundary) => boundary.key === key)
              .flatMap(({ key, ranges }) =>
                ranges.flatMap(({ boxes }) =>
                  boxes.map((box) => ({ key, ...box })),
                ),
              );
          },
          { usageJson: JSON.stringify(fixture.usage), key },
        );
        expect(local).toEqual([{ key, ...expected }]);
      }
    });
  }
}
