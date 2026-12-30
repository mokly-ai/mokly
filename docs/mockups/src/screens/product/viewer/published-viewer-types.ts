import type { ReactNode } from "react";

import type { CanvasView } from "@mokly/ui/canvas-stage";
import type { MarkerRecord } from "@mokly/ui/embedded-layout";

import type { SampleChange } from "../../../fixtures/viewer-catalogue";

import type { ScreenFrame } from "./published-frames";
import type { SampleSelection } from "./sample-screen";

/**
 * What the reader's bar and right panel offer of the agents panel: New
 * branch's + and the Agent tab for a reader who can start a branch, the
 * Agent tab alone for a reviewer or on a private project on Free, and
 * neither for a reader with no connected GitHub account or on a project that
 * Mokly cannot push to.
 */
export type AgentAccess = "start" | "read" | "none";

/**
 * The agents panel that a drawing opens: the right panel on the cloud's
 * Agent tab, and what the stage shows under it: `edited` frames, which
 * draw the change of the agent's turn, and `cover`
 * over the preview pane, such as the note over the start branch's screens
 * while a sandbox starts.
 */
export interface AgentTab {
  panel: ReactNode;
  edited?: boolean;
  /** The part of the first frame that the reader selected. */
  selected?: SampleSelection;
  cover?: ReactNode;
}

/**
 * The Threads panel that a drawing shows above the catalogue, in the same
 * floating panel. On a phone the two share one sheet, which `sheet` draws
 * open.
 */
export interface ThreadsView {
  panel: ReactNode;
  sheet?: boolean;
}

/**
 * The right panel open on Inspect with a part of the first frame selected,
 * and what the stage shows under it: frames that draw a rendered `change`,
 * and `status` over the preview, such as the status of a prop edit's render.
 */
export interface InspectTab {
  panel: ReactNode;
  change?: SampleChange;
  selected?: SampleSelection;
  status?: ReactNode;
}

/**
 * What a comments drawing adds to the ready viewer: the right panel on the
 * cloud's Comments tab, the pins in the `markers` slot, which show while
 * the tab is current, also with a phone's sheet closed, the canvas's view,
 * the frames that the stage shows, and, while a pick runs, its prompt in
 * the bar's centre in place of the publication pill. A drawing without it
 * draws no pin.
 */
export interface CommentsView {
  panel: ReactNode;
  markers: readonly MarkerRecord[];
  view: CanvasView;
  frames: readonly ScreenFrame[];
  /** While a pick runs: the drawing that its Cancel leads to. */
  pickCancelTo?: string;
}
