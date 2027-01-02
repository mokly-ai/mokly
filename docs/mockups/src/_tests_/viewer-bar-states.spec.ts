import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { screenFile } from "./catalogue-paths";

/**
 * How the publication pill shows a hover and the keyboard's focus: its frame
 * draws both in its own shape, and the focus glow shows whole on every side.
 * Last, the waiting pill keeps the layout of the loaded pill of each bar.
 */

/** The bars that hold the pill: the package's, and the cloud's own. */
const bars = [
  ["the package's bar", "app/viewer/branch"],
  ["the cloud's own bar", "app/viewer/branch/build"],
] as const;

const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

/* The glow is the Canvas `signalFill` at 35%, mixed by hand in sRGB over the
   bar's white surface. */
const onBar = [171, 221, 198];
/** The Canvas accent ink, `signalDeep`, of the focus line. */
const line = [6, 122, 69];

/** The colour of the glow outside each side of the frame, and of its line. */
async function focusMark(page: Page, frame: Locator) {
  const box = await frame.boundingBox();
  if (!box) throw new Error("the frame has no box");
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const at = {
    line: [middle.x, Math.round(box.y)],
    top: [middle.x, box.y - 1],
    right: [Math.ceil(right), middle.y],
    bottom: [middle.x, Math.ceil(bottom)],
    left: [box.x - 1, middle.y],
  } as const;
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ({ shot, at }) => {
      const image = new Image();
      image.src = "data:image/png;base64," + shot;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const paint = canvas.getContext("2d");
      if (!paint) throw new Error("the browser gives no canvas");
      paint.drawImage(image, 0, 0);
      const pixel = ([x, y]: readonly [number, number]) => [
        ...paint.getImageData(Math.floor(x), Math.floor(y), 1, 1).data,
      ];
      return {
        line: pixel(at.line).slice(0, 3),
        top: pixel(at.top).slice(0, 3),
        right: pixel(at.right).slice(0, 3),
        bottom: pixel(at.bottom).slice(0, 3),
        left: pixel(at.left).slice(0, 3),
      };
    },
    { shot, at },
  );
}

/** A colour within one step of each channel, which the browser rounds. */
function near(color: readonly number[]) {
  return color.map((channel) => expect.closeTo(channel, -0.5));
}

for (const [bar, path] of bars)
  for (const viewport of ["desktop", "mobile"] as const)
    test(
      "the pill draws its hover and its focus in its own frame: " +
        bar +
        " " +
        viewport,
      async ({ page }) => {
        await page.setViewportSize(viewports[viewport]);
        await page.goto(pathToFileURL(screenFile(path, viewport)).href);
        const pill = page.locator(".fo-canvas-pill").filter({ visible: true });
        // A drawing's control that leads to another drawing is a link.
        const control = pill.getByRole("button").or(pill.getByRole("link"));
        await page.keyboard.press("Tab");

        await test.step("the focus glows on every side", async () => {
          await control.focus();
          await expect(control).toHaveCSS("outline-style", "none");
          expect(await focusMark(page, pill)).toEqual({
            line,
            top: near(onBar),
            right: near(onBar),
            bottom: near(onBar),
            left: near(onBar),
          });
          await control.blur();
        });

        await test.step("a hover fills the whole frame", async () => {
          await control.hover();
          // The Canvas ink at 5% over `surfaceMuted`.
          await expect(pill).toHaveCSS(
            "background-color",
            /^color\(srgb 0\.9349\d* 0\.9349\d* 0\.9352\d*\)$/,
          );
        });
      },
    );

/** Where the visible parts of the page's one shown pill stand in its frame. */
function pillLayout(page: Page) {
  return page.evaluate(() => {
    const shown = (root: ParentNode, part: string) =>
      [...root.querySelectorAll(part)]
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0);
    const pill = [...document.querySelectorAll(".fo-canvas-pill")].find(
      (element) => element.getBoundingClientRect().width > 0,
    );
    if (!pill) throw new Error("the page shows no pill");
    const frame = pill.getBoundingClientRect();
    const glyphs = shown(pill, ".fo-canvas-pill-glyph");
    const reference = shown(pill, ".fo-top-reference")[0];
    const chevrons = shown(pill, ".fo-canvas-pill-chevron");
    const rules = shown(pill, ".fo-canvas-pill-rule");
    const next = rules[0] ?? chevrons[0];
    if (!reference || !next) throw new Error("the pill misses a part");
    return {
      height: frame.height,
      glyphs: glyphs.map((box) => [box.left - frame.left, box.width]),
      reference: reference.left - frame.left,
      afterReference: next.left - reference.right,
      rules: rules.length,
      chevrons: chevrons.map((box) => [frame.right - box.right, box.width]),
    };
  });
}

for (const [bar, drawing, size] of [
  ["a phone's compact bar", "mobile", viewports.mobile],
  ["a narrow window's compact bar", "desktop", { width: 900, height: 844 }],
  ["the full bar", "desktop", viewports.desktop],
] as const)
  test(
    "the waiting pill keeps the loaded pill's layout: " + bar,
    async ({ page }) => {
      await page.setViewportSize(size);
      const layoutOf = async (screen: string) => {
        await page.goto(
          pathToFileURL(screenFile(screen, drawing, "light")).href,
        );
        return pillLayout(page);
      };
      const loaded = await layoutOf("app/viewer/pull-request");
      expect(loaded.glyphs).toHaveLength(1);
      expect(loaded.chevrons).toHaveLength(1);
      expect(await layoutOf("app/viewer/loading/project")).toEqual(loaded);
    },
  );
