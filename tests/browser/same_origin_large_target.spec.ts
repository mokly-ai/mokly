import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

// The inner view is 100 by 60 pixels. The target is 260 by 300 pixels and
// starts 300 pixels right of and 400 pixels below the first corner.
let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<div id="outer" style={{position:"absolute",left:20,top:20,width:160,height:40,overflow:"hidden"}}>
      <div style={{width:160,height:500}}>
        <div style={{height:200}} />
        <div id="inner" style={{width:100,height:60,overflow:"hidden"}}>
          <div style={{width:900,height:1200}}>
            <div style={{height:400}} />
            <div style={{marginLeft:300}}>
              <action.Component moklyInstance="target" label="Target" />
            </div>
          </div>
        </div>
      </div>
    </div>`,
    actionRender: `(props) => <div id={props.label} style={{width:260,height:300,background:"red"}} />`,
  });
});
test.afterAll(async () => fixture?.close());

interface Offsets {
  /** The start offsets of the inner container. */
  left: number;
  top: number;
  /** The start offset of the outer container. */
  outer: number;
}

/** Scroll to the target through both frame methods, and compare the browser. */
async function scrollsFrom(
  page: Page,
  start: Offsets,
  /** Styles for the elements with these ids. */
  styles: Record<string, string> = {},
) {
  await mountLocalFrame(page, fixture);
  const element = (await listedIds(page))("Target");
  const key = fixture.usage.instances.find(({ id }) => id === "target")!.key;
  const results = await page.evaluate(
    async ({ element, key, start, styles }) => {
      const { mounted } = window as unknown as FrameTestWindow;
      const doc =
        document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
      const inner = doc.getElementById("inner")!;
      const outer = doc.getElementById("outer")!;
      for (const [id, style] of Object.entries(styles))
        doc.getElementById(id)!.style.cssText += style;
      async function after(scroll: () => Promise<void> | void) {
        inner.scrollTo(start.left, start.top);
        outer.scrollTo(0, start.outer);
        await scroll();
        const [boundary] = await mounted.listElementBoundaries!([element]);
        return {
          inner: [inner.scrollLeft, inner.scrollTop],
          outer: outer.scrollTop,
          shown: boundary!.boxes.map(({ width, height }) => [width, height]),
        };
      }
      return {
        element: await after(() => mounted.scrollToElement!(element)),
        instance: await after(() => mounted.scrollTo(key)),
        browser: await after(() =>
          doc
            .getElementById("Target")!
            .scrollIntoView({ block: "nearest", inline: "nearest" }),
        ),
      };
    },
    { element, key, start, styles },
  );
  return results;
}

const shown = [[100, 40]];

test("a scroll request shows the near end of a target larger than its containers", async ({
  page,
}) => {
  // The target lies after the view on both axes, so its start comes first.
  const after = { inner: [300, 400], outer: 200, shown };
  expect(await scrollsFrom(page, { left: 0, top: 0, outer: 0 })).toEqual({
    element: after,
    instance: after,
    browser: after,
  });
  // The target lies before the view on both axes, so its end comes first. The
  // inner view lies before the outer view and is larger, so its end comes too.
  const before = { inner: [460, 640], outer: 220, shown };
  expect(await scrollsFrom(page, { left: 800, top: 1100, outer: 400 })).toEqual(
    { element: before, instance: before, browser: before },
  );
});

test("a scroll request leaves a view that a larger target fills", async ({
  page,
}) => {
  const filled = { inner: [350, 500], outer: 210, shown };
  expect(await scrollsFrom(page, { left: 350, top: 500, outer: 210 })).toEqual({
    element: filled,
    instance: filled,
    browser: filled,
  });
});

test("a mirrored container shows the near end of a larger target in its own pixels", async ({
  page,
}) => {
  const after = { inner: [300, 400], outer: 200, shown };
  expect(
    await scrollsFrom(
      page,
      { left: 0, top: 0, outer: 0 },
      { inner: "transform:scale(-1)" },
    ),
  ).toEqual({ element: after, instance: after, browser: after });
});

test("an outer container shows the near end of a target without a width", async ({
  page,
}) => {
  const after = { inner: [250, 400], outer: 220, shown: [] };
  expect(
    await scrollsFrom(
      page,
      { left: 250, top: 0, outer: 400 },
      { Target: "width:0" },
    ),
  ).toEqual({ element: after, instance: after, browser: after });
});

test("a target that just fits a turned container stays whole for an outer container", async ({
  page,
}) => {
  // The target starts before the scroll range, so the inner container shows
  // only a part of it. The scaled half turn gives the edges a small error.
  const { element, instance } = await scrollsFrom(
    page,
    { left: 0, top: 0, outer: 0 },
    {
      inner: "transform:rotate(180deg) scale(1.1)",
      outer: "height:160px",
      Target: "width:100px;height:60px;translate:-350px -427px",
    },
  );
  for (const { inner, outer } of [element, instance]) {
    expect(inner).toEqual([0, 0]);
    expect(Math.round(outer)).toBe(133);
  }
});
