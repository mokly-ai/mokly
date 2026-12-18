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

/** The pins of each drawing, by their names, and the part each marks. */
export const pinnedDrawings: Record<string, Record<string, Part>> = {
  "product/viewer/standalone/comments": {
    "Maya Chen, Button · hero": heroAction,
    "Alex, Heading": heading,
  },
  "product/viewer/standalone/comments/thread": {
    "Maya Chen, Button · hero": heroAction,
    "Alex, Heading": heading,
  },
  "product/viewer/standalone/comments/thread/element": {
    "Maya Chen, Button · hero": heroAction,
    "Alex, Heading": heading,
  },
  "product/viewer/standalone/comments/resolved": {
    "Maya Chen, Card · feature": firstCard,
  },
  "product/viewer/standalone/comments/place/guess": {
    "Maya Chen, Button · hero": heroAction,
    "Alex, Heading, may have moved": heading,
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
