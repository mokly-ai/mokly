/**
 * The height of the right panel on the wide layout, under the right panel
 * size contract: the panel ends with the selected tab's content, up to its
 * full height, and a change of tab or of the content moves its bottom edge,
 * also on its way to another height. A change of the window's height, of the
 * panel's width or of the Layers separator, and reduced motion, change it at
 * once.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  expectElementDetails,
  openWelcome,
} from "./canvas_selection_actions.js";
import { layer } from "./layers_actions.js";
import { panelRests } from "./panel_actions.js";
import { openPanelTab } from "./workspace_actions.js";

const panelOf = (page: Page) => page.getByRole("region", { name: "Panel" });

/** The box of an element, in page pixels. */
async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error("The element has no box");
  return { ...bounds, bottom: bounds.y + bounds.height };
}

/** Wait until the panel's height rests, and return it. */
async function restingHeight(page: Page): Promise<number> {
  await panelRests(page);
  return (await box(panelOf(page))).height;
}

/**
 * Click an element of the panel, and return the panel's height just before
 * the click, and at the start and the end of its motion, none when the height
 * changed at once.
 */
async function clickHeights(target: Locator) {
  return target.evaluate(async (element: HTMLElement) => {
    const panel = element.closest<HTMLElement>("[data-floating-panel]")!;
    const before = panel.offsetHeight;
    element.click();
    // The motion starts after the layout of the first frame.
    for (let frame = 0; frame < 2; frame += 1)
      await new Promise((resolve) => requestAnimationFrame(resolve));
    const [motion] = panel.getAnimations();
    if (!motion) return { before, motion: undefined };
    motion.pause();
    motion.currentTime = 0;
    const first = panel.offsetHeight;
    motion.finish();
    await motion.finished;
    return { before, motion: { first, last: panel.offsetHeight } };
  });
}

test("the panel ends with its tab's content, and a change of tab or of the content moves its bottom edge there", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  await openPanelTab(page, "Browse");
  const canvas = await box(page.locator("[data-mokly-stage]"));
  const browse = await restingHeight(page);
  const place = await box(panelOf(page));
  expect(place.y).toBeCloseTo(canvas.y + 8, 0);
  expect(place.bottom).toBeLessThan(canvas.bottom - 8);
  const content = page.locator(".mbk-panel-tab-body:not([hidden])");
  expect((await box(content)).bottom).toBeCloseTo(place.bottom, 0);

  const tab = page.getByRole("tab", { name: "Inspect", exact: true });
  const changed = await clickHeights(tab);
  expect(changed.before).toBe(Math.round(browse));
  expect(changed.motion?.first).toBe(changed.before);
  const inspect = await restingHeight(page);
  expect(inspect).not.toBeCloseTo(browse, 0);
  expect(changed.motion?.last).toBe(Math.round(inspect));
  expect((await box(panelOf(page))).y).toBeCloseTo(canvas.y + 8, 0);

  // Closing the frame's row takes its layers out of the tree.
  const row = layer(page, "Desktop · Light");
  const closed = await clickHeights(row.locator("[data-layer-disclosure]"));
  expect(closed.motion?.first).toBe(Math.round(inspect));
  expect(await restingHeight(page)).toBeLessThan(inspect);
});

test("content taller than the canvas ends the panel 8px above the canvas's bottom edge and scrolls inside it", async ({
  page,
}) => {
  await openWelcome(page);
  await openPanelTab(page, "Browse");
  await page.setViewportSize({ width: 1440, height: 320 });
  const canvas = page.locator("[data-mokly-stage]");
  await expect
    .poll(async () =>
      Math.round(
        (await box(canvas)).bottom - (await box(panelOf(page))).bottom,
      ),
    )
    .toBe(8);
  const body = panelOf(page).locator("[data-floating-scroll]");
  expect(
    await body.evaluate(
      (element) => element.scrollHeight > element.clientHeight,
    ),
  ).toBe(true);
});

test("a move of the Layers separator changes the panel's height at once", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  const before = await restingHeight(page);
  const separator = page.getByRole("separator", { name: "Resize Layers" });
  await separator.focus();
  const motions = await separator.evaluate(async (element) => {
    element.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" }),
    );
    for (let frame = 0; frame < 2; frame += 1)
      await new Promise((resolve) => requestAnimationFrame(resolve));
    return element.closest("[data-floating-panel]")!.getAnimations().length;
  });
  expect(motions).toBe(0);
  await expect
    .poll(async () => (await box(panelOf(page))).height)
    .toBeCloseTo(before + 16, 0);
});

test("under reduced motion a change of tab changes the panel's height at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWelcome(page);
  await openPanelTab(page, "Browse");
  const tab = page.getByRole("tab", { name: "Inspect", exact: true });
  const { before, motion } = await clickHeights(tab);
  expect(motion).toBeUndefined();
  expect((await box(panelOf(page))).height).not.toBeCloseTo(before, 0);
});

test("a change of tab during a motion turns the panel from its place to the new height", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  const inspect = await restingHeight(page);
  await openPanelTab(page, "Browse");
  const browse = await restingHeight(page);
  const turned = await panelOf(page).evaluate(async (panel: HTMLElement) => {
    const tab = (name: string) =>
      [...panel.querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (element) => element.textContent === name,
      )!;
    tab("Inspect").click();
    for (let frame = 0; frame < 2; frame += 1)
      await new Promise((resolve) => requestAnimationFrame(resolve));
    const [first] = panel.getAnimations();
    first!.pause();
    first!.currentTime = 60;
    const place = panel.offsetHeight;
    tab("Browse").click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const motions = panel.getAnimations();
    motions[0]!.pause();
    motions[0]!.currentTime = 0;
    const start = panel.offsetHeight;
    motions[0]!.finish();
    return { count: motions.length, end: panel.offsetHeight, place, start };
  });
  expect(turned.place).not.toBe(Math.round(browse));
  expect(turned.place).not.toBe(Math.round(inspect));
  expect(turned).toEqual({
    count: 1,
    end: Math.round(browse),
    place: turned.place,
    start: turned.place,
  });
});

/** Count each motion of the panel's height that starts from now on. */
async function countMotions(page: Page): Promise<() => Promise<number>> {
  await panelOf(page).evaluate((panel: HTMLElement) => {
    const animate = panel.animate.bind(panel);
    panel.dataset["motions"] = "0";
    panel.animate = (...options) => {
      panel.dataset["motions"] = `${Number(panel.dataset["motions"]) + 1}`;
      return animate(...options);
    };
  });
  return async () => Number(await panelOf(page).getAttribute("data-motions"));
}

test("a change of the window's height or of the panel's width changes the panel's height at once", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  // A share that the reader chose, so the tree follows the window's height.
  await page.getByRole("separator", { name: "Resize Layers" }).focus();
  await page.keyboard.press("ArrowDown");
  const tall = await restingHeight(page);
  const motions = await countMotions(page);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect
    .poll(async () => (await box(panelOf(page))).height)
    .toBeLessThan(tall - 50);
  await panelRests(page);
  expect(await motions()).toBe(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await openPanelTab(page, "Browse");
  const before = await restingHeight(page);
  const counted = await motions();
  await page.getByRole("separator", { name: "Resize panel" }).focus();
  await page.keyboard.press("Home");
  await expect
    .poll(async () => (await box(panelOf(page))).height)
    .not.toBeCloseTo(before, 0);
  await panelRests(page);
  expect(await motions()).toBe(counted);
});
