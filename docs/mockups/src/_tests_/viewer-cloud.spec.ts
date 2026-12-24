import { pathToFileURL } from "node:url";

import { tokens } from "@mokly-cloud/tokens/tokens";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { screenFile } from "./catalogue-paths";
import type { Scheme } from "./catalogue-paths";
import { rgb } from "./color-metrics";

/**
 * The cloud as the browser paints it, which the attributes in
 * `viewer-cloud.test.ts` cannot say: the outline's colour in each state of the
 * machine, and the sheen of a start with and without reduced motion.
 */

const status = "app/viewer/menus/cloud-machine";

async function openCloud(page: Page, path: string, scheme: Scheme) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(pathToFileURL(screenFile(path, "desktop", scheme)).href);
  return page.locator(".fo-cloud-glyph");
}

for (const scheme of ["light", "dark"] as const)
  test(
    "the outline is green only while the machine runs: " + scheme,
    async ({ page }) => {
      const { accent, textMuted } = tokens.color[scheme];
      expect(accent).not.toBe(textMuted);
      for (const [path, color] of [
        [status, accent],
        [status + "/starting", textMuted],
        [status + "/paused", textMuted],
      ] as const) {
        const glyph = await openCloud(page, path, scheme);
        await expect(glyph, path).toHaveCSS("color", rgb(color));
        const outline = glyph.locator("svg").first();
        await expect(outline, path).toHaveCSS("stroke", rgb(color));
        await expect(outline, path).toHaveCSS("stroke-width", "1.5px");
      }
    },
  );

/** Where the sheen's band stands at each time of its sweep. */
function bandAt(page: Page, times: readonly number[]) {
  return page.locator(".fo-cloud-sheen").evaluate((sheen, at) => {
    const [sweep, ...more] = sheen.getAnimations();
    if (sweep === undefined || more.length > 0) return [];
    sweep.pause();
    return at.map((time) => {
      sweep.currentTime = time;
      return Number.parseFloat(getComputedStyle(sheen).maskPosition);
    });
  }, times);
}

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the sheen sweeps from one side of the starting cloud to the other", async ({
    page,
  }) => {
    const glyph = await openCloud(page, status + "/starting", "light");
    const { width } = (await glyph.boundingBox())!;
    const [from, middle, to, again] = await bandAt(page, [0, 650, 1299, 1300]);
    expect(from).toBe(-width);
    expect(middle).toBeCloseTo(0, 0);
    expect(to).toBeCloseTo(width, 0);
    // The next sweep starts again. One that ended would rest in the middle.
    expect(again).toBeCloseTo(-width, 0);
    // Only the band paints: without its mask, the bright copy covers the
    // whole outline, and the picture is the same at each time.
    const picture = async (time: number) => {
      await bandAt(page, [time]);
      return (await glyph.screenshot({ animations: "allow" })).toString(
        "base64",
      );
    };
    const [left, centre, next] = [
      await picture(0),
      await picture(650),
      await picture(1300),
    ];
    expect(centre).not.toBe(left);
    expect(next).toBe(left);
  });
});

test("the sheen stands in the middle for a reader who asks for reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCloud(page, status + "/starting", "light");
  const sheen = page.locator(".fo-cloud-sheen");
  await expect(sheen).toBeVisible();
  await expect
    .poll(() => sheen.evaluate((node) => getComputedStyle(node).maskPosition))
    .toBe("0% 0%");
});
