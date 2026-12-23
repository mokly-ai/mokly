import type { PersonColorIndex } from "@mokly/ui/palette";

import type { ElementRef, InstanceRef } from "./types.js";

export type { PersonColorIndex } from "@mokly/ui/palette";

/** A canvas frame, named by the view it shows. */
export interface FrameRef {
  screenPath: string;
  stepIndex?: number;
  /** Reading frames have no viewport. */
  viewport?: InstanceRef["viewport"];
  colorScheme: InstanceRef["colorScheme"];
}
export interface StagePointer {
  frame: FrameRef;
  /** The closest point in the frame's document, in CSS pixels. */
  x: number;
  y: number;
  /** The offset from that point, in screen pixels. */
  dx: number;
  dy: number;
}
/** The titles of a stage report: its frame's entry, and the selected component. */
export interface StageNames {
  screen: string;
  /** The registered component of the selected instance, or of the instance that holds the selected element. */
  component?: { path: string; title: string };
}
export interface StageView {
  zoom: number;
  frame: FrameRef;
  /** The point at the stage's centre, in CSS pixels from the frame's top left. */
  x: number;
  y: number;
  /** The viewer gives them in each report, and ignores them in a host's view. */
  names?: StageNames;
}
export interface StageViewOptions {
  /** Keep the current view if the stage does not show the requested frame. */
  exactFrame?: boolean | undefined;
}
export interface StageViewEvent {
  /** Null while the canvas holds no section or when the viewer ends its reports. */
  view: StageView | null;
  reader: boolean;
}
export interface StageSelection {
  frame: FrameRef;
  key?: string;
  /** The selected element, which the viewer describes when the reader selects it. */
  element?: ElementRef;
  /** The viewer gives them in each report, and ignores them in a host's selection. */
  names?: StageNames;
}

/** Reports of the local reader's stage for a host that shares presence. */
export interface StagePresenceEvents {
  onStagePointer?: (pointer: StagePointer | null) => void;
  onStageViewChange?: (event: StageViewEvent) => void;
  onStageSelectionChange?: (selection: StageSelection | null) => void;
}

/** Another reader of the same catalogue. */
export interface ViewerPerson {
  /** Names the person across their tabs. */
  id: string;
  name: string;
  kind: "person" | "agent";
  /** One of the palette's eight people colours. */
  color: PersonColorIndex;
}
export interface RemoteCursor {
  /** Names the cursor, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  pointer: StagePointer;
}
export interface RemoteSelection {
  /** Names the selection, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  selection: StageSelection;
}
export interface CatalogueReader {
  person: ViewerPerson;
  /** The entry that the person reads. */
  screenPath: string;
}
