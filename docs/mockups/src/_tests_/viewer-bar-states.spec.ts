import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { screenFile } from "./catalogue-paths";

/**
 * How the publication pill and New branch's + show a hover and the keyboard's
 * focus: each frame draws both in its own shape, with square corners where the
 * two frames meet. The focus glow shows whole on every side, over the control
 * beside it, and leaves that control its own press area.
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
   bar's white surface and over the muted surface of the joined control. */
const onBar = [171, 221, 198];
const onNeighbour = [168, 218, 195];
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

/** The name of the control that a press 4px inside the frame's start reaches. */
function pressedAtStart(frame: Locator): Promise<string | null | undefined> {
  return frame.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return document
      .elementFromPoint(box.left + 4, box.top + box.height / 2)
      ?.closest("[aria-label]")
      ?.getAttribute("aria-label");
  });
}

for (const [bar, path] of bars)
  for (const viewport of ["desktop", "mobile"] as const)
    test(
      "the pill and the + draw their hover and their focus in their own frames: " +
        bar +
        " " +
        viewport,
      async ({ page }) => {
        await page.setViewportSize(viewports[viewport]);
        await page.goto(pathToFileURL(screenFile(path, viewport)).href);
        const join = page.locator(".fo-pill-join").filter({ visible: true });
        const pill = join.locator(".fo-canvas-pill");
        const plus = join.locator(".fo-new-branch-frame");
        // A drawing's control that leads to another drawing is a link.
        const control = (frame: Locator) =>
          frame.getByRole("button").or(frame.getByRole("link"));
        await page.keyboard.press("Tab");

        await test.step("the pill's focus glows on every side, and each control keeps its press", async () => {
          await control(pill).focus();
          await expect(control(pill)).toHaveCSS("outline-style", "none");
          expect(await focusMark(page, pill)).toEqual({
            line,
            top: near(onBar),
            right: near(onNeighbour),
            bottom: near(onBar),
            left: near(onBar),
          });
          expect(await pressedAtStart(pill)).toMatch(
            /^calummoore\/sydney-v1, /,
          );
          expect(await pressedAtStart(plus)).toBe("New branch");
        });

        await test.step("the +'s focus glows on every side", async () => {
          await control(plus).focus();
          await expect(control(plus)).toHaveCSS("outline-style", "none");
          expect(await focusMark(page, plus)).toEqual({
            line,
            top: near(onBar),
            right: near(onBar),
            bottom: near(onBar),
            left: near(onNeighbour),
          });
          await control(plus).blur();
        });

        await test.step("a hover fills each whole frame", async () => {
          for (const frame of [pill, plus]) {
            await control(frame).hover();
            // The Canvas ink at 5% over `surfaceMuted`.
            await expect(frame).toHaveCSS(
              "background-color",
              /^color\(srgb 0\.9349\d* 0\.9349\d* 0\.9352\d*\)$/,
            );
          }
        });
      },
    );
