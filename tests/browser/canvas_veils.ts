import type { Locator, Page } from "@playwright/test";

/** The veils of the canvas's frames, in the canvas's order. */
export function veils(page: Page): Locator {
  return page.locator("[data-mokly-stage] .mbk-canvas-frame-veil");
}

/**
 * The opacity of each frame's veil, in the canvas's order: `"1"` over a
 * dimmed frame, whose veil's colour holds the strength, and `"0"` over a
 * clear frame.
 */
export function veilOpacities(page: Page): Promise<string[]> {
  return veils(page).evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).opacity),
  );
}

/** The order of a frame's veil among the canvas's veils. */
export function veilIndex(frame: Locator): Promise<number> {
  return frame.evaluate((element) =>
    [
      ...document.querySelectorAll("[data-mokly-stage] .mbk-canvas-frame-veil"),
    ].indexOf(
      element.closest("figure")!.querySelector(".mbk-canvas-frame-veil")!,
    ),
  );
}

/** A computed colour as its 0 to 255 channels and its alpha. */
interface Colour {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

/**
 * Parse a computed colour, which Chrome gives as `rgb()`, `rgba()` or, for a
 * mix, `color(srgb …)` with channels from 0 to 1. The channels round to whole
 * steps and the alpha to hundredths, so each form of one colour compares
 * equal.
 */
function colour(value: string): Colour {
  const number = "(-?[\\d.]+(?:e-?\\d+)?)";
  const srgb = new RegExp(
    `^color\\(srgb ${number} ${number} ${number}(?: / ${number})?\\)$`,
    "u",
  ).exec(value);
  const rgb = new RegExp(
    `^rgba?\\(${number}, ${number}, ${number}(?:, ${number})?\\)$`,
    "u",
  ).exec(value);
  const match = srgb ?? rgb;
  if (!match) throw new Error(`Unexpected computed colour: ${value}`);
  const scale = srgb ? 255 : 1;
  const [red, green, blue] = match
    .slice(1, 4)
    .map((channel) => Math.round(Number(channel) * scale));
  const alpha = Math.round(Number(match[4] ?? 1) * 100) / 100;
  return { red: red!, green: green!, blue: blue!, alpha };
}

/** The computed background colour of a frame's veil. */
export async function veilColour(frame: Locator): Promise<Colour> {
  return colour(
    await frame.evaluate(
      (element) =>
        getComputedStyle(
          element.closest("figure")!.querySelector(".mbk-canvas-frame-veil")!,
        ).backgroundColor,
    ),
  );
}

/** The computed background colour of the canvas. */
export async function canvasColour(page: Page): Promise<Colour> {
  return colour(
    await page
      .locator("[data-mokly-stage]")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  );
}
