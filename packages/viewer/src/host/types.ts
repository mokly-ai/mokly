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
/**
 * The owner region of a described element: the root region of a component's
 * own page, or the copy of an instance or slot region, counted from 0 in
 * the order of the view's usage records.
 */
export type ElementOwner =
  { kind: "root" } | { kind: "instance" | "slot"; key: string; copy: number };
/** One element of one view, described by its place and its details. */
export interface ElementRef {
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  /** The owner region, or null for an element outside every region. */
  owner: ElementOwner | null;
  /** The child indexes from the owner region down to the element. */
  path: readonly number[];
  tag: string;
  id: string | null;
  className: string | null;
  /** The own-text digest. */
  text: number;
  /** The element's place in the owner box, or null without a box. */
  position: { x: number; y: number } | null;
}
/** How the viewer found a described element: at its place, or by a score. */
export type ElementMatch = "exact" | "guess";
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
  /** For an element marker that is `visible` or `hidden` only. */
  match?: ElementMatch;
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
}
export interface ViewerEvents {
  onSelectionChange?: (selection: ViewerSelection) => void;
  onScreenNavigate?: (event: ScreenNavigateEvent) => void;
  onInstanceHover?: (event: InstanceEvent) => void;
  onInstanceClick?: (event: InstanceEvent) => void;
  onPickStart?: () => void;
  onPickEnd?: (event: PickEnd) => void;
  onMarkerChange?: (states: readonly MarkerState[]) => void;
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
  kind: "comparison" | "previous-version";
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
    slots?: ViewerSlots;
    ref?: Ref<MoklyViewerHandle>;
  };
