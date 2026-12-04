import type { CSSProperties, ReactNode, Ref } from "react";

import type { Box, FrameAdapter, FrameNavigation } from "@mokly/frame";
import type { CatalogueReadModel } from "@mokly/model";

import type { DetailSource, IndexSource } from "../catalogue/sources.js";

export type {
  DetailResult,
  DetailSource,
  IndexSource,
} from "../catalogue/sources.js";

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
export interface StageViewEvent {
  view: StageView | null;
  reader: boolean;
}
export interface StageSelection {
  frame: FrameRef;
  key?: string;
}
export interface InstanceEvent {
  instance: InstanceRef | null;
  boxes: readonly Box[];
  frame: { entryPath: string; stepIndex?: number };
}
export interface ViewerMarker {
  id: string;
  instance: InstanceRef;
  content: ReactNode;
}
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
export type PickEnd =
  | { reason: "selected"; instance: InstanceRef }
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
  scrollToInstance(instance: InstanceRef): Promise<void>;
  startPick(): Promise<void>;
  cancelPick(): void;
  setStageView(view: StageView): void;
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
 * The catalogue index v10 as an object with its artifact origin, or its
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

export type MoklyViewerProps = SourceProps &
  SelectionProps &
  ViewerEvents & {
    /** Interface appearance; omission means `auto`. */
    theme?: ViewerTheme;
    frameAdapter?: FrameAdapter;
    markers?: readonly ViewerMarker[];
    slots?: ViewerSlots;
    ref?: Ref<MoklyViewerHandle>;
  };
