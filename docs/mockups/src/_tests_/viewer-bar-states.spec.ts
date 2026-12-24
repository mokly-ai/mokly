import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { screenFile } from "./catalogue-paths";

/**
 * How the publication pill and New branch's + show a hover and the keyboard's
 * focus: each frame draws both in its own shape, with square corners where the
 * two frames meet, and no slot of the bar cuts the focus glow.
 */

/** The bars that hold the pill: the package's, and the cloud's own. */
const bars = [
  ["the package's bar", "app/viewer/branch"],
  ["the cloud's own bar", "app/viewer/branch/build"],
] as const;

/** The ancestors that cut a box drawn 3px around the frame. */
function cutsGlow(frame: Locator): Promise<string[]> {
  return frame.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const cuts: string[] = [];
    for (let at = node.parentElement; at; at = at.parentElement) {
      if (getComputedStyle(at).overflowX === "visible") continue;
      const outer = at.getBoundingClientRect();
      if (
        outer.left > box.left - 3 ||
        outer.top > box.top - 3 ||
        outer.right < box.right + 3 ||
        outer.bottom < box.bottom + 3
      )
        cuts.push(at.className);
    }
    return cuts;
  });
}

/** The colour that a frame fills with, as the bytes that it paints. */
function fill(frame: Locator): Promise<number[]> {
  return frame.evaluate((node) => {
    const paint = document.createElement("canvas").getContext("2d");
    if (!paint) throw new Error("the browser gives no canvas");
    paint.fillStyle = getComputedStyle(node).backgroundColor;
    paint.fillRect(0, 0, 1, 1);
    return [...paint.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
}

for (const [bar, path] of bars)
  test(
    "the pill and the + draw their hover and their focus in their own frames: " +
      bar,
    async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(pathToFileURL(screenFile(path, "desktop")).href);
      const join = page.locator(".fo-pill-join").filter({ visible: true });
      const pill = join.locator(".fo-canvas-pill");
      const plus = join.locator(".fo-new-branch-frame");
      await page.keyboard.press("Tab");
      for (const [name, frame] of [
        ["the pill", pill],
        ["the +", plus],
      ] as const)
        await test.step(name, async () => {
          // A drawing's control that leads to another drawing is a link.
          const button = frame.getByRole("button").or(frame.getByRole("link"));
          await expect(frame).toHaveCSS("box-shadow", "none");
          await button.focus();
          // The Canvas accent ink, and its solid green at 35%.
          await expect(frame).toHaveCSS("border-color", "rgb(6, 122, 69)");
          await expect(frame).toHaveCSS("box-shadow", /0px 0px 0px 3px$/);
          await expect(button).toHaveCSS("box-shadow", "none");
          expect(await cutsGlow(frame)).toEqual([]);
          await button.blur();

          await button.hover();
          // The Canvas ink at 5% over `surfaceMuted`, mixed by hand in sRGB.
          await expect.poll(() => fill(frame)).toEqual([235, 237, 234]);
          await page.mouse.move(0, 0);
        });
    },
  );
