import type { Page } from "@playwright/test";

/**
 * Where each pin of a comments drawing stands against the part that its
 * thread is on, for `viewer.spec.ts`: a marker's box is the drawn part's
 * box in the frame of the part's view, which the drawings compute from the
 * canvas's view and the sample screen's layout, and which the app's viewer
 * measures.
 */

/** A drawn part: its frame's viewport and scheme, and its element's class. */
type Part = { viewport: string; scheme: string; selector: string };

const heroAction: Part = {
  viewport: "mobile",
  scheme: "light",
  selector: ".fo-sample-action",
};
const heading: Part = {
  viewport: "desktop",
  scheme: "light",
  selector: ".fo-sample-title",
};
const firstCard: Part = {
  viewport: "desktop",
  scheme: "light",
  selector: ".fo-sample-card",
};

/** The hero's pin, which both forms draw, by its name. */
const heroPin = { "Maya Chen, Button · hero": heroAction };

/**
 * The pins of each drawing on each form, by their names, and the part each
 * marks. A phone's stage shows the light mobile view alone, so it draws the
 * hero's pin only.
 */
export const pinnedDrawings: Record<
  "desktop" | "mobile",
  Record<string, Record<string, Part>>
> = {
  desktop: {
    "app/viewer/branch/comments": { ...heroPin, "Alex, Heading": heading },
    "app/viewer/branch/comments/thread": {
      ...heroPin,
      "Alex, Heading": heading,
    },
    "app/viewer/branch/comments/thread/element": {
      ...heroPin,
      "Alex, Heading": heading,
    },
    "app/viewer/branch/comments/hidden": heroPin,
    "app/viewer/branch/comments/resolved": {
      "Maya Chen, Card · feature": firstCard,
    },
    "app/viewer/branch/comments/place/guess": {
      ...heroPin,
      "Alex, Heading, may have moved": heading,
    },
  },
  mobile: {
    "app/viewer/branch/comments": heroPin,
    "app/viewer/branch/comments/closed": heroPin,
    "app/viewer/branch/comments/thread": heroPin,
    "app/viewer/branch/comments/new/pick": heroPin,
  },
};

/** The box of the first element of a part in its frame, in page pixels. */
function partBox({ viewport, scheme, selector }: Part) {
  const frame = document.querySelector(
    `[data-canvas-frame="${viewport}"][data-preview-color-scheme="${scheme}"]`,
  );
  const box = frame?.querySelector(selector)?.getBoundingClientRect();
  return box && { left: box.left, top: box.top, width: box.width };
}

/** The box of the marker whose pin a name names, in page pixels. */
function markBox(name: string) {
  const pin = [...document.querySelectorAll(".fo-comment-pin")].find(
    (candidate) => candidate.getAttribute("title") === name,
  );
  const box = pin?.closest(".fo-comment-mark")?.getBoundingClientRect();
  return box && { left: box.left, top: box.top, width: box.width };
}

/**
 * How far each pin's marker stands from its part, in page pixels, at its
 * left, its top and its width, for the open drawing whose pins `pins` names.
 * A pin or a part that the drawing lacks stands infinitely far.
 */
export async function pinOffsets(
  page: Page,
  pins: Record<string, Part>,
): Promise<Record<string, number[]>> {
  const offsets: Record<string, number[]> = {};
  for (const [name, part] of Object.entries(pins)) {
    const mark = await page.evaluate(markBox, name);
    const drawn = await page.evaluate(partBox, part);
    offsets[name] = (["left", "top", "width"] as const).map((side) =>
      mark && drawn ? Math.abs(mark[side] - drawn[side]) : Infinity,
    );
  }
  return offsets;
}
