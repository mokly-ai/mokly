/**
 * The helpers of the right panel's tab strip spec: they name a tab as the
 * host, turn the reader's wheel over the strip, and read
 * where the strip shows a tab and where it paints its fade.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import type {} from "./viewer_harness.js";

/** The fade's width at an edge past which tabs stand. */
export const FADE = 24;

/** The panel's tab strip in the viewer `root`. */
function panelStrip(root: Locator): Locator {
  return root.getByRole("tablist", { name: "Panel" });
}

/**
 * Name the panel's tab as the host. The reader cannot do this, and a host's
 * value moves no focus, so the strip's own scroll alone shows the tab.
 */
export async function nameTab(page: Page, panelTab: string) {
  await page.evaluate((next) => {
    const host = window.viewerHarness.get("one");
    Object.assign(host.props, { panelTab: next });
    host.render();
  }, panelTab);
}

/** A host tab whose id is its label in lower case. */
export function hostTab(label: string): HarnessHostTab {
  return { id: label.toLowerCase(), label, content: "fill" };
}

/** Open the phone sheet of the harness's viewer with the host's tabs. */
export async function openSheet(
  page: Page,
  url: string,
  hostTabs: readonly HarnessHostTab[],
  { direction = "ltr", width = 390 } = {},
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    ({ dir, tabs }) => {
      document.documentElement.dir = dir;
      window.viewerHarness.start("one", { hostTabs: tabs, responsive: true });
    },
    { dir: direction, tabs: hostTabs },
  );
  const root = page.locator("#one");
  await root
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Browse", exact: true })
    .click();
  await expect(root.getByRole("tab", { name: "Browse" })).toBeVisible();
  return root;
}

/** Give the viewer another list of host tabs, as the host. */
export async function setHostTabs(
  page: Page,
  hostTabs: readonly HarnessHostTab[],
) {
  await page.evaluate((tabs) => {
    const host = window.viewerHarness.get("one");
    host.props.slots = {
      ...host.props.slots,
      hostTabs: tabs.map(window.viewerHarness.hostTab),
    };
    host.render();
  }, hostTabs);
}

/** The distance of the label of a tab from each edge of the strip. */
export function labelPlace(root: Locator, label: string) {
  return panelStrip(root)
    .getByText(label, { exact: true })
    .evaluate((text) => {
      const strip = text.closest('[role="tablist"]')!.getBoundingClientRect();
      const shown = text.getBoundingClientRect();
      return { start: shown.left - strip.left, end: strip.right - shown.right };
    });
}

/**
 * Where the strip shows the tab `label`: its distance from each edge of the
 * strip, whether tabs stand past the strip's start and end, the width of
 * the fade at the strip's left and right edges, and the height that a
 * scroll bar takes.
 */
export function stripPlace(root: Locator, label: string) {
  return panelStrip(root).evaluate((strip: HTMLElement, name: string) => {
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
    // left fade's width, black to the right fade's width, transparent. The
    // browser can also give the transparent stops a length. The stops give
    // the fades' widths; `paintedFades` reads the edge that each one paints.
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
 * share `part` of the strip's scroll range. A negative share turns it
 * toward the strip's left edge.
 */
export async function wheelStrip(page: Page, root: Locator, part: number) {
  const strip = panelStrip(root);
  const range = await strip.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  const box = await strip.boundingBox();
  if (!box) throw new Error("The strip is not shown");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(Math.round(range * part), 0);
}

/** Whether the strip shows the tab whole, clear of each edge's fade. */
export async function shownWhole(
  root: Locator,
  label: string,
): Promise<boolean> {
  const place = await stripPlace(root, label);
  return (
    place.start >= (place.before ? FADE : 0) &&
    place.end >= (place.after ? FADE : 0)
  );
}

/**
 * Whether the strip's mask changes what the page paints in a band of the
 * fade's width at the strip's left and right edges. The strip takes a solid
 * fill, a state that the reader cannot make, so that each band shows the
 * mask's alpha over the panel. The bands take only the rows above the
 * labels, so a band holds the fill alone. Each band is shot with the mask
 * and with the mask set to `none`, in one run, with no stored baseline.
 */
export async function paintedFades(page: Page, root: Locator) {
  const strip = panelStrip(root);
  const rows = await strip.evaluate((element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    // The top of the labels' line boxes, which hold each glyph.
    let labels = box.bottom;
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = text.nextNode(); node; node = text.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      labels = Math.min(labels, range.getBoundingClientRect().top);
    }
    return {
      left: Math.ceil(box.left),
      right: Math.floor(box.right),
      top: Math.ceil(box.top),
      height: Math.floor(labels) - Math.ceil(box.top),
    };
  });
  if (rows.height < 1) throw new Error("No row of the strip is clear");
  const band = (x: number) => ({
    x,
    y: rows.top,
    width: FADE,
    height: rows.height,
  });
  const shoot = async () => ({
    left: await page.screenshot({ clip: band(rows.left) }),
    right: await page.screenshot({ clip: band(rows.right - FADE) }),
  });
  await strip.evaluate((element: HTMLElement) => {
    element.style.background = "rgb(255, 0, 255)";
  });
  const masked = await shoot();
  await strip.evaluate((element: HTMLElement) => {
    element.style.maskImage = "none";
  });
  const bare = await shoot();
  await strip.evaluate((element: HTMLElement) => {
    element.style.removeProperty("background");
    element.style.removeProperty("mask-image");
  });
  return {
    left: !masked.left.equals(bare.left),
    right: !masked.right.equals(bare.right),
  };
}
