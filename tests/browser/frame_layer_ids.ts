import assert from "node:assert/strict";

import type { Page } from "@playwright/test";

import type { FrameTestWindow } from "./frame_adapter_fixture.js";
import { awaitViewerWork } from "./viewer_work.js";

/**
 * List the element layers of the test page's mounted frame, and give the
 * session id of an element by its `id` attribute.
 */
export async function listedIds(page: Page): Promise<(id: string) => number> {
  const layers = await awaitViewerWork(page, () =>
    window.holdViewerWork(
      (async () => {
        const { mounted } = window as unknown as FrameTestWindow;
        const listed = await mounted.listElements!();
        return listed.layers.map(({ element, id }) => ({ element, id }));
      })(),
    ),
  );
  return (id) => {
    const layer = layers.find((candidate) => candidate.id === id);
    assert.ok(layer, id);
    return layer.element;
  };
}
