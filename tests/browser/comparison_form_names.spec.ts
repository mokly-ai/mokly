/**
 * A scrolling form in both versions of a compared page, whose controls have
 * the names of the DOM members that the viewer reads on a compared element.
 * Such a control hides the member on its form.
 */

import { PANE_DOCUMENT_URL } from "./comparison_frames.js";
import {
  expectRegionsAt,
  expectRegionsAtRest,
  regionRange,
} from "./comparison_region_offsets.js";
import { expectStackAt } from "./comparison_scroll.js";
import {
  comparisonSection,
  openComparison,
  paneFrame,
} from "./comparison_sections.js";
import { comparisonPaths, test } from "./comparison_test.js";

const MEMBERS = [
  "attributes",
  "clientHeight",
  "clientLeft",
  "clientTop",
  "clientWidth",
  "getAttribute",
  "getBoundingClientRect",
  "isConnected",
  "isContentEditable",
  "localName",
  "nodeType",
  "ownerDocument",
  "parentElement",
  "querySelectorAll",
  "scrollHeight",
  "scrollLeft",
  "scrollTo",
  "scrollTop",
  "scrollWidth",
  "textContent",
];

// The form has no id, role or name, so its two versions pair by their score.
// They do not overlap and share four of five words, which is too little for a
// pair unless both have the same tag.
const form = ".named";
const markup = (offset: number, words: string) =>
  `<form class="named" tabindex="0" style="margin-top:${offset}px;width:300px;height:100px;border:3px solid;overflow:auto">
  ${MEMBERS.map((name) => `<input type="hidden" name="${name}">`).join("")}
  <h2>${words}</h2>
  <a href="#named-end">End</a>
  <p style="width:900px;height:400px">Text</p>
  <div id="named-end" style="width:40px;margin-left:860px">End</div>
</form>`;

test("a scrolling form whose controls have the names of DOM members scrolls as any region does", async ({
  page,
}) => {
  await page.route(PANE_DOCUMENT_URL, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const before = route.request().url().includes("/snapshots/before/");
    const named = before
      ? markup(150, "Named old controls")
      : markup(0, "Named controls");
    await route.fulfill({
      response,
      body: html.replace(/<body[^>]*>/u, (body) => body + named),
    });
  });
  await openComparison(page, comparisonPaths.regionsPage, "desktop", "Overlay");
  const desktop = comparisonSection(page, "desktop");
  const top = paneFrame(desktop, "after");
  // Playwright reads the members that the names hide, so the page acts itself.
  const act = (action: "follow" | "focus") =>
    top.evaluate((frame: HTMLIFrameElement, name) => {
      const doc = frame.contentDocument!;
      const region = doc.querySelector(".named")!;
      frame.contentWindow!.focus();
      if (name === "follow")
        doc.querySelector<HTMLElement>(".named a")!.click();
      else HTMLElement.prototype.focus.call(region);
    }, action);

  await act("focus");
  await page.keyboard.press("ArrowRight");
  await expectRegionsAt(desktop, form, [40, 40], "x");
  await page.keyboard.press("PageDown");
  await expectRegionsAtRest(desktop, form, (offset) => offset > 0);
  await page.keyboard.press("End");
  const end = await regionRange(top, form);
  await expectRegionsAt(desktop, form, [end, end]);
  await expectStackAt(desktop, 0);
  // At its end, the form leaves the key to the page.
  await page.keyboard.press("ArrowDown");
  await expectStackAt(desktop, 40);
  await page.keyboard.press("Home");
  await expectRegionsAt(desktop, form, [0, 0]);

  // The anchor's target is in the last corner of the form.
  await act("follow");
  await expectRegionsAt(desktop, form, [end, end]);
  await expectRegionsAt(desktop, form, [600, 600], "x");
});
