/** The host records each frame's stage without reading package markup. */

import { createContext } from "react";
import type { RefObject } from "react";

/** Why the canvas leaves a mounted frame out. */
export type FrameAway = "comparison" | "other-view";

export interface FrameLayout {
  /** Set while the canvas leaves the frame out. */
  away?: FrameAway | undefined;
  stage: RefObject<HTMLDivElement | null> | undefined;
}

export const FrameStageContext = createContext<
  RefObject<HTMLDivElement | null> | undefined
>(undefined);
