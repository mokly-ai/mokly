/** The wait for the next load of a frame, through a held promise. */

import type { Locator } from "@playwright/test";

import { frameDocumentState } from "./frame_address.js";

/**
 * Run `step` in the test, and wait for the next `load` event of the
 * `<iframe>` that `frame` finds. Return the URL of the document that loaded:
 * read at its `load` event, or for a document of another origin read after
 * it as `frameDocumentState` says, or `null` when the frame has no document.
 *
 * The listener starts before the step, so a load that the step starts
 * cannot pass unseen. A handle holds the object that holds the promise of
 * the load, so the browser keeps the promise until the reply, as
 * `awaitViewerWork` in `viewer_work.ts` says. An evaluation that returned
 * the promise itself would hold it only weakly.
 */
export async function untilFrameLoads(
  frame: Locator,
  step: () => Promise<unknown>,
): Promise<string | null> {
  const listener = await frame.evaluateHandle((iframe: HTMLIFrameElement) => ({
    loaded: new Promise<string | null>((resolve) => {
      iframe.addEventListener(
        "load",
        () => resolve(iframe.contentDocument?.URL ?? null),
        { once: true },
      );
    }),
  }));
  try {
    await step();
    // `evaluateHandle` awaits the held promise itself. `evaluate` would
    // await a new promise that only the protocol references.
    const loaded = await listener.evaluateHandle(({ loaded }) => loaded);
    try {
      return (
        (await loaded.jsonValue()) ??
        (await frameDocumentState(frame))?.url ??
        null
      );
    } finally {
      await loaded.dispose();
    }
  } finally {
    await listener.dispose();
  }
}
