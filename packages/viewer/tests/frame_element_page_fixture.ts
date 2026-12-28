/**
 * A frame page that a test changes under a shown element highlight: its lists
 * give the page's layers, and a request for an element that the page no
 * longer holds rejects with `missing-instance`.
 */

import { act } from "@testing-library/react";

import type { Box, ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { fixtureLayers, visibleBox } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";

/** The page after a script put an equal `main`, session id 5, in place. */
export const replaced: ElementLayers = {
  layers: [{ ...fixtureLayers.layers[0]!, element: 5 }],
  places: [],
};

/** The new `main` stands 40 pixels right of the old one. */
const boxOf = (element: number): Box =>
  element === 5 ? { ...visibleBox, x: 60 } : visibleBox;

/**
 * A mount whose page the test changes. A list gives the page's layers, and a
 * request for an element that the page does not hold rejects with
 * `missing-instance`. The frame answers each request in a later task, and a
 * measurement or a scroll after `page.hold` too, while the test sets one.
 * `page.reads` and `page.scrolls` record each request when it arrives.
 */
export function pageMount() {
  const page: {
    layers: ElementLayers;
    reads: number[][];
    rejected: number;
    scrolls: number[];
    hold?: Promise<void> | undefined;
  } = { layers: fixtureLayers, reads: [], rejected: 0, scrolls: [] };
  const holds = (element: number) =>
    page.layers.layers.some((layer) => layer.element === element);
  const mounted = elementMount(async () => page.layers);
  mounted.listElementBoundaries = async (elements) => {
    await flush();
    page.reads.push([...elements]);
    await page.hold;
    if (!elements.every(holds)) {
      page.rejected++;
      throw new FrameError("missing-instance");
    }
    return elements.map((element) => ({ element, boxes: [boxOf(element)] }));
  };
  mounted.scrollToElement = async (element) => {
    await flush();
    page.scrolls.push(element);
    await page.hold;
    if (!holds(element)) throw new FrameError("missing-instance");
  };
  return { mounted, page };
}

/** The text of each highlight label. */
export function labels(container: HTMLElement): (string | null)[] {
  return Array.from(
    container.querySelectorAll("[data-mokly-label-layer] .mbk-highlight-label"),
    (label) => label.textContent,
  );
}

/** The left edge of each drawn mask outline, by the viewport of its frame. */
export function outlines(
  container: HTMLElement,
): Record<string, (string | null)[]> {
  const drawn: Record<string, (string | null)[]> = {};
  for (const mask of container.querySelectorAll<HTMLElement>(
    ".mbk-highlight-layer",
  ))
    drawn[mask.dataset["highlightViewport"] ?? ""] = Array.from(
      mask.querySelectorAll(".mbk-highlight-outline"),
      (outline) => outline.getAttribute("x"),
    );
  return drawn;
}

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}

/** Settle a few frames, as the frame answers each request in a later task. */
export async function settle(rounds = 3): Promise<void> {
  for (let round = 0; round < rounds; round++) await settleGeometry();
}
