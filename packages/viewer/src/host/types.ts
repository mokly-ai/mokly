import type { CSSProperties, ReactNode, Ref } from "react";

import type { Box, FrameAdapter, FrameNavigation } from "@mokly/frame";
import type { CatalogueReadModel } from "@mokly/model";
import type { PersonColorIndex } from "@mokly/ui/palette";

import type { DetailSource, IndexSource } from "../catalogue/sources.js";

export type {
  DetailResult,
  DetailSource,
  IndexSource,
} from "../catalogue/sources.js";
export type { PersonColorIndex } from "@mokly/ui/palette";

export interface ViewerSelection {
  screenPath: string | null;
  /** Exact removed record; absent selects current or uniquely identified history. */
  snapshotId?: string | undefined;
  view: "all" | "changes";
  viewport: "mobile" | "desktop" | "both";
  colorScheme: "light" | "dark";
  search: string;
  tags: readonly string[];
}
export interface InstanceRef {
  screenPath: string;
  /** Required for a flow occurrence; absent for a standalone screen or component. */
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  key: string;
}
export interface ElementRef {
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  documentKey: string;
  element: number;
}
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
export interface StageView {
  zoom: number;
  frame: FrameRef;
  /** The point at the stage's centre, in CSS pixels from the frame's top left. */
  x: number;
  y: number;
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
export interface InstanceEvent {
  instance: InstanceRef | null;
  /** The element under the pointer, beside the instance. */
  element: ElementRef | null;
  boxes: readonly Box[];
  frame: { entryPath: string; stepIndex?: number };
}
export type ViewerMarker =
  | { id: string; instance: InstanceRef; content: ReactNode }
  | { id: string; element: ElementRef; content: ReactNode };
export type MarkerStatus = "visible" | "hidden" | "unavailable";
export interface MarkerState {
  id: string;
  status: MarkerStatus;
}
export interface ScreenNavigateEvent {
  screenPath: string;
  /** Present exactly when the committed destination is historical content. */
  snapshotId?: string;
  fragment?: string;
  navigation?: FrameNavigation;
}
export type PickTarget = "instance" | "element";
export type PickEnd =
  | { reason: "selected"; instance: InstanceRef }
  | { reason: "selected"; element: ElementRef }
  | {
      reason:
        | "cancelled"
        | "escape"
        | "navigation"
        | "source-change"
        | "evidence"
        | "error";
    };
export interface ViewerError {
  code:
    "catalogue" | "version" | "selection" | "frame" | "comparison" | "markers";
  message: string;
  /** Version diagnostics for a host's details surface, separate from product copy. */
  details?: string;
}
export interface ViewerSlots {
  topBarStart?: ReactNode;
  /** Host content in the centre of the top bar. */
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  railStart?: ReactNode;
  railEnd?: ReactNode;
  /** Host content in the Changes tab, after the change stepper. */
  changesStart?: ReactNode;
  sidePanel?: { content: ReactNode; width: CSSProperties["width"] };
  stageOverlay?: { content: ReactNode; pointerEvents: "none" | "auto" };
  emptyState?: ReactNode;
}
export interface MoklyViewerHandle {
  select(selection: Partial<ViewerSelection>): void;
  highlightInstance(instance: InstanceRef | null): Promise<void>;
  highlightInstances(instances: readonly InstanceRef[]): Promise<void>;
  highlightElements(elements: readonly ElementRef[]): Promise<void>;
  scrollToInstance(instance: InstanceRef): Promise<void>;
  scrollToElement(element: ElementRef): Promise<void>;
  startPick(target?: PickTarget): Promise<void>;
  cancelPick(): void;
  /** Move the stage while no reader move waits for its report. */
  setStageView(view: StageView, options?: StageViewOptions): void;
}
export interface ViewerEvents {
  onSelectionChange?: (selection: ViewerSelection) => void;
  onScreenNavigate?: (event: ScreenNavigateEvent) => void;
  onInstanceHover?: (event: InstanceEvent) => void;
  onInstanceClick?: (event: InstanceEvent) => void;
  onPickStart?: () => void;
  onPickEnd?: (event: PickEnd) => void;
  onMarkerChange?: (states: readonly MarkerState[]) => void;
  onStagePointer?: (pointer: StagePointer | null) => void;
  onStageViewChange?: (event: StageViewEvent) => void;
  onStageSelectionChange?: (selection: StageSelection | null) => void;
  onError?: (error: ViewerError) => void;
}
export type SelectionProps =
  | {
      selection: ViewerSelection;
      onSelectionChange: (selection: ViewerSelection) => void;
      defaultSelection?: never;
    }
  | {
      selection?: never;
      defaultSelection?: Partial<ViewerSelection>;
      onSelectionChange?: (selection: ViewerSelection) => void;
    };
/**
 * The catalogue index v11 as an object with its artifact origin, or its
 * absolute HTTP(S) URL; and the detail source of every entry.
 */
export type SourceProps = { detail: DetailSource } & (
  | { index: CatalogueReadModel; baseUrl: string | URL }
  | { index: Exclude<IndexSource, CatalogueReadModel>; baseUrl?: never }
);

/**
 * Appearance of the interface around previews. `auto` follows the reader's
 * preferred color scheme and remains independent of preview selection.
 */
export type ViewerTheme = "auto" | "dark" | "light";

/** A read that the viewer makes itself, which a host transport carries. */
export interface ViewerRead {
  url: URL;
  kind: "element-map" | "comparison" | "previous-version";
  signal: AbortSignal;
}
export type ViewerTransport = (read: ViewerRead) => Promise<Response>;

export type MoklyViewerProps = SourceProps &
  SelectionProps &
  ViewerEvents & {
    /** Interface appearance; omission means `auto`. */
    theme?: ViewerTheme;
    frameAdapter?: FrameAdapter;
    transport?: ViewerTransport;
    markers?: readonly ViewerMarker[];
    /** The pointers of other readers, which the canvas draws on their frames. */
    remoteCursors?: readonly RemoteCursor[];
    /** The canvas selections of other readers, which Inspect draws. */
    remoteSelections?: readonly RemoteSelection[];
    /** Who reads which entry, which the catalogue draws on the entry's row. */
    readers?: readonly CatalogueReader[];
    slots?: ViewerSlots;
    ref?: Ref<MoklyViewerHandle>;
  };
