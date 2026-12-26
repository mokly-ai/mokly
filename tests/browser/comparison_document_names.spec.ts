/**
 * Both versions of a compared page with an image for each member name of
 * `document`. Such an image hides the member on the document. Playwright
 * reads those members too, so the spec reads and acts through the prototypes.
 */

import { expect, type Locator } from "@playwright/test";

import { PANE_DOCUMENT_URL } from "./comparison_frames.js";
import { viewportOffset } from "./comparison_scroll.js";
import {
  comparisonSection,
  paneFrame,
  sharedViewports,
  type Side,
} from "./comparison_sections.js";
import { comparisonPaths, test } from "./comparison_test.js";
import { chooseMode } from "./comparison_ui.js";
import { chooseViewport } from "./workspace_actions.js";

const markup = (names: readonly string[], side: Side) =>
  `<style>body { background: ${side === "after" ? "rgb(1, 2, 3)" : "rgb(4, 5, 6)"} }</style>
<b id="label">Named region</b>
<div class="named" role="region" aria-labelledby="label" tabindex="0" style="position:absolute;top:50px;left:0;width:300px;height:100px;overflow:auto;font:10px/20px sans-serif">
  <a class="inside" href="#named-end">End</a>
  <a class="by-name" href="#named-place">Place</a>
  <a class="away" href="../../unowned.html">Away</a>
  <div style="height:400px">Text</div>
  <div id="named-end" style="height:20px">End</div>
</div>
<a name="named-place" style="position:absolute;top:700px;left:0">Place</a>
<div style="height:3000px">Text</div>
${names.map((name) => `<img name="${name}" alt="" hidden>`).join("")}`;

/** What each version shows: its canvas colour, its page and its region. */
const versions = (section: Locator) =>
  section.evaluate((element) =>
    (["before", "after"] as const).map((side) => {
      const pane = element.querySelector(`.mb-pane--${side}`);
      const doc = pane?.querySelector("iframe")?.contentDocument;
      if (!pane || !doc) return null;
      const root: Element | null = Reflect.get(
        Document.prototype,
        "scrollingElement",
        doc,
      );
      const region = Document.prototype.querySelector.call(doc, ".named");
      return {
        colour: pane
          .querySelector<HTMLElement>(".mb-pane-doc")
          ?.style.getPropertyValue("--mbk-comparison-canvas"),
        page: root?.scrollTop,
        region: region?.scrollTop,
      };
    }),
  );

test("a compared page that names images after each member of its document scrolls as any page does", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  let names: readonly string[] = [];
  await page.route(PANE_DOCUMENT_URL, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const before = route.request().url().includes("/snapshots/before/");
    const named = markup(names, before ? "before" : "after");
    await route.fulfill({
      response,
      body: html.replace(/<body[^>]*>/u, (body) => body + named),
    });
  });
  await page.goto(`/view/${comparisonPaths.regionsPage}/`);
  names = await page.evaluate(() => {
    const found = new Set<string>();
    let from: object = document;
    while ((from = Object.getPrototypeOf(from) as object))
      for (const name of Object.getOwnPropertyNames(from)) found.add(name);
    return [...found];
  });
  expect(names).toContain("scrollingElement");
  await chooseViewport(page, "desktop");
  await chooseMode(page, "Overlay");
  const section = comparisonSection(page, "desktop");
  const frame = paneFrame(section, "after");
  /** Focus or click an element; false when the viewer cancels the click. */
  const act = (selector: string, action: "click" | "focus") =>
    frame.evaluate(
      (element: HTMLIFrameElement, [css, name]) => {
        const doc = element.contentDocument!;
        const node = Document.prototype.querySelector.call(doc, css);
        element.contentWindow!.focus();
        if (name === "focus") return (node as HTMLElement).focus();
        return node!.dispatchEvent(
          new MouseEvent(name, { bubbles: true, cancelable: true }),
        );
      },
      [selector, action] as const,
    );
  const expectAt = async (top: number, region: number) => {
    await expect
      .poll(() => versions(section))
      .toEqual([
        { colour: "rgb(4, 5, 6)", page: top, region },
        { colour: "rgb(1, 2, 3)", page: top, region },
      ]);
    await expect
      .poll(async () => (await viewportOffset(sharedViewports(section))).y)
      .toBe(top);
  };
  await expectAt(0, 0);
  expect(
    await frame.evaluate(
      (element: HTMLIFrameElement) => element.contentDocument!.body.localName,
    ),
  ).toBe("img");

  await act(".named", "focus");
  await page.keyboard.press("ArrowDown");
  await expectAt(0, 40);
  await page.keyboard.press("End");
  await expectAt(0, 340);
  // At its end, the region leaves the key to the page.
  await page.keyboard.press("ArrowDown");
  await expectAt(40, 340);
  await page.keyboard.press("ArrowUp");
  await expectAt(40, 300);
  // The anchor's target is the last 20 pixels of the region, 80 below its top.
  expect(await act(".inside", "click")).toBe(false);
  await expectAt(130, 340);
  expect(await act(".by-name", "click")).toBe(false);
  await expectAt(700, 340);
  expect(await act(".away", "click")).toBe(false);
});
