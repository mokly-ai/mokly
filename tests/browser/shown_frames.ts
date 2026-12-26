/**
 * The frames that the stage shows. A canvas frame can hold a standby, an
 * element that loads the next screen's page behind the live page, which the
 * stage does not show. These selectors leave it out, so a count of the
 * stage's frames is a count of the frames that the reader sees.
 */

import type { Locator, Page } from "@playwright/test";

/** Each element of the stage's frames, but a standby. */
export const SHOWN_FRAMES = "#mb-main iframe:not(.mbk-frag-standby)";

/** The elements of the stage's frames that `SHOWN_FRAMES` finds. */
export function shownFrames(page: Page): Locator {
  return page.locator(SHOWN_FRAMES);
}
