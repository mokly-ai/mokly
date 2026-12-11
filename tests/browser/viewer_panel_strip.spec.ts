/**
 * The right panel's tab strip when its tabs pass its width, under the
 * inspector design's right panel rules: the strip scrolls sideways with no
 * scroll bar, an edge past which tabs stand fades out over 24px, also while
 * the reader scrolls the strip, and the strip scrolls the least distance
 * that shows the selected tab whole, clear of the fade, when the selected
 * tab changes and when the panel opens or changes its width.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

/** The fade's width at an edge past which tabs stand. */
const FADE = 24;

const AGENT: HarnessHostTab = { id: "agent", label: "Agent", content: "fill" };
const REVIEW: HarnessHostTab = {
  id: "review",
  label: "Review",
  content: "fill",
};
const ACCESSIBILITY: HarnessHostTab = {
  id: "accessibility",
  label: "Accessibility",
  content: "fill",
};

/** Start the harness's viewer at a page width with the host's tabs. */
async function start(
  page: Page,
  width: number,
  hostTabs: readonly HarnessHostTab[],
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    (tabs) =>
      window.viewerHarness.start("one", { hostTabs: tabs, responsive: true }),
    hostTabs,
  );
}

/**
 * Name the panel's tab as the host. The reader cannot do this, and a host's
 * value moves no focus, so the strip's own scroll alone shows the tab.
 */
async function nameTab(page: Page, panelTab: string) {
  await page.evaluate((next) => {
    const host = window.viewerHarness.get("one");
    Object.assign(host.props, { panelTab: next });
    host.render();
  }, panelTab);
}

/**
 * Where the strip shows the tab `label`: its distance from each edge of the
 * strip, whether tabs stand past the strip's start and end, the width of
 * the fade at the strip's left and right edges, and the height that a
 * scroll bar takes.
 */
function stripPlace(root: Locator, label: string) {
  return root
    .getByRole("tablist", { name: "Panel" })
    .evaluate((strip: HTMLElement, name: string) => {
      const tab = [...strip.querySelectorAll('[role="tab"]')].find(
        (element) => element.textContent === name,
      );
      if (!tab) throw new Error(`No tab ${name}`);
      const box = strip.getBoundingClientRect();
      const shown = tab.getBoundingClientRect();
      // Split CSS text at each `separator` outside parentheses.
      const split = (text: string, separator: RegExp) => {
        const parts: string[] = [];
        let depth = 0;
        let from = 0;
        for (let index = 0; index < text.length; index += 1) {
          const char = text.charAt(index);
          if (char === "(") depth += 1;
          else if (char === ")") depth -= 1;
          else if (depth === 0 && separator.test(char)) {
            parts.push(text.slice(from, index));
            from = index + 1;
          }
        }
        return [...parts, text.slice(from)].filter((part) => part !== "");
      };
      // The width of a length, such as `calc(100% - 24px)`, in the strip.
      const resolve = (length: string) => {
        const frame = document.createElement("div");
        const probe = document.createElement("div");
        frame.style.cssText = `position: absolute; width: ${box.width}px`;
        probe.style.width = length;
        frame.append(probe);
        document.body.append(frame);
        const width = probe.getBoundingClientRect().width;
        frame.remove();
        return width;
      };
      // The mask's gradient runs left to right: transparent, black from the
      // left fade's width, black to the right fade's width, transparent.
      // The browser can also give the transparent stops a length.
      const mask = getComputedStyle(strip).maskImage;
      const opaque =
        mask === "none"
          ? []
          : split(mask.slice(mask.indexOf("(") + 1, -1), /,/)
              .map((stop) => split(stop.trim(), /\s/))
              .filter(
                ([colour, length]) =>
                  length !== undefined &&
                  colour !== "to" &&
                  colour !== "transparent" &&
                  // An alpha of 0, as `rgba(0, 0, 0, 0)` or `rgb(0 0 0 / 0)`.
                  !/^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(colour ?? ""),
              )
              .map(([, length]) => resolve(length ?? ""));
      const left = opaque.at(0) ?? 0;
      const right = opaque.at(-1) ?? box.width;
      // `scrollLeft` runs from 0 to the range in either text direction,
      // toward the right or toward the left.
      const offset = Math.abs(strip.scrollLeft);
      return {
        start: Math.round(shown.left - box.left),
        end: Math.round(box.right - shown.right),
        before: offset > 0,
        after: Math.ceil(offset + strip.clientWidth) < strip.scrollWidth,
        fade: { left: Math.round(left), right: Math.round(box.width - right) },
        bar: strip.offsetHeight - strip.clientHeight,
      };
    }, label);
}

/**
 * Turn a sideways mouse wheel over the strip, as a reader does, by the
 * share `part` of the strip's scroll range.
 */
async function wheelStrip(page: Page, root: Locator, part: number) {
  const strip = root.getByRole("tablist", { name: "Panel" });
  const range = await strip.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  const box = await strip.boundingBox();
  if (!box) throw new Error("The strip is not shown");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(Math.round(range * part), 0);
}

/** Whether the strip shows the tab whole, clear of each edge's fade. */
async function shownWhole(root: Locator, label: string): Promise<boolean> {
  const place = await stripPlace(root, label);
  return (
    place.start >= (place.before ? FADE : 0) &&
    place.end >= (place.after ? FADE : 0)
  );
}

test("on a phone the sheet's strip scrolls sideways under a fade with no scroll bar, shows the selected tab whole when the host names it and when the sheet opens on it, and fades the edges past which tabs stand as a sideways wheel scrolls it", async ({
  page,
}) => {
  await start(page, 390, [AGENT, REVIEW, ACCESSIBILITY]);
  const root = page.locator("#one");
  const dock = root.getByRole("group", { name: "Canvas controls" });
  await dock.getByRole("button", { name: "Browse", exact: true }).click();
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      start: 0,
      before: false,
      after: true,
      fade: { left: 0, right: FADE },
      bar: 0,
    });
  await nameTab(page, "accessibility");
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
    });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  await root.getByRole("button", { name: "Close panel", exact: true }).click();
  await dock
    .getByRole("button", { name: "Accessibility", exact: true })
    .click();
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  await nameTab(page, "browse");
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      start: 0,
      before: false,
      after: true,
      fade: { left: 0, right: FADE },
    });
  // The reader's own scroll moves the fades, with no change of tab.
  await wheelStrip(page, root, 0.5);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      before: true,
      after: true,
      fade: { left: FADE, right: FADE },
    });
  await wheelStrip(page, root, 1);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
    });
});

/**
 * Give the harness's host tab `id` another width. The reader cannot change
 * the app's width, so the host renders the viewer again with the new option.
 */
async function setWidth(page: Page, id: string, width: number) {
  await page.evaluate(
    ([tab, next]) => {
      const host = window.viewerHarness.get("one");
      const tabs = host.props.slots?.hostTabs ?? [];
      host.props.slots = {
        ...host.props.slots,
        hostTabs: tabs.map((each) =>
          each.id === tab ? { ...each, width: next } : each,
        ),
      };
      host.render();
    },
    [id, width] as const,
  );
}

test("when the right panel narrows, the strip scrolls to show the selected tab whole", async ({
  page,
}) => {
  await start(page, 1280, [AGENT, REVIEW, { ...ACCESSIBILITY, width: 440 }]);
  const root = page.locator("#one");
  await nameTab(page, "accessibility");
  // The tab's 440px panel holds every tab, so the strip does not scroll.
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: false,
      after: false,
      fade: { left: 0, right: 0 },
    });
  await setWidth(page, "accessibility", 300);
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
      bar: 0,
    });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
});

test("a strip whose tabs fit draws no fade and does not scroll", async ({
  page,
}) => {
  await start(page, 1440, [AGENT]);
  const root = page.locator("#one");
  await nameTab(page, "agent");
  await expect
    .poll(() => stripPlace(root, "Agent"))
    .toMatchObject({
      before: false,
      after: false,
      fade: { left: 0, right: 0 },
      bar: 0,
    });
});
