import type { CSSProperties, ReactNode, Ref } from "react";

import type { Box, FrameAdapter, FrameNavigation } from "@mokly/frame";
import type { CatalogueReadModel } from "@mokly/model";

import type { DetailSource, IndexSource } from "../catalogue/sources.js";

import type { ViewerLiveSource } from "./live_source.js";
import type {
  CatalogueReader,
  RemoteCursor,
  RemoteSelection,
  StagePointer,
  StageSelection,
  StageView,
  StageViewEvent,
  StageViewOptions,
} from "./presence.js";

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
/** `"browse"`, `"inspect"`, `"changes"`, or the `id` of a host tab. */
export type ViewerPanelTab = string;
/**
 * One of the host's own tabs of the right panel, which the strip lists after
 * Browse, Inspect and Changes, in the host's order.
 */
export interface ViewerHostTab {
  /**
   * The tab's name in `panelTab` and `onPanelTabChange`. A tab whose `id` is
   * `browse`, `inspect`, `changes` or an earlier host tab's is left out, with
   * a console warning.
   */
  id: string;
  label: string;
  /** The glyph that the compact dock draws before the label. */
  icon: ReactNode;
  /** The tab's body, which a host slot holds. */
  content: ReactNode;
  /**
   * The height of the right panel's sheet in the compact layout while the
   * tab is current. The sheet takes it when it opens on the tab, when the
   * tab becomes current in it, and at each change of the value while the
   * tab shows. The reader can still drag the sheet. Without it the sheet
   * keeps its own height, as for Inspect and Changes.
   */
  sheetHeight?: "compact" | "expanded";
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
  /**
   * Host content after the shown entry's change status: in the head of its
   * section, and in the entry bar of the compact layout.
   */
  statusEnd?: ReactNode;
  /** The host's tabs of the right panel, after Browse, Inspect and Changes. */
  hostTabs?: readonly ViewerHostTab[];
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
  /**
   * Show the right panel on its current tab. In the compact layout, while an
   * entry shows, it opens the panel's sheet in place of an open catalogue
   * sheet; the full layout shows the panel already.
   */
  showPanel(): void;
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
  /**
   * Hears each tab of the right panel that the reader chooses, and while the
   * viewer keeps the tab, each change of it.
   */
  onPanelTabChange?: (tab: ViewerPanelTab) => void;
  /**
   * Takes the search keys, ⌘K, Ctrl+K and `/`, where the viewer hears them:
   * on its embedded root and from a canvas frame. The viewer calls it in
   * place of moving focus to its search field, and the field then shows no
   * key hint and names no keys. A host opens its own search with it, such as
   * a command palette.
   */
  onSearchKey?: () => void;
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
 * The right panel's tab. A host that names the tab hears each choice of the
 * reader and passes the tab that shows; without `panelTab` the viewer keeps
 * the tab and reports each change.
 */
export type PanelTabProps =
  | {
      panelTab: ViewerPanelTab;
      onPanelTabChange: (tab: ViewerPanelTab) => void;
    }
  | {
      panelTab?: never;
      onPanelTabChange?: (tab: ViewerPanelTab) => void;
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

/** A viewer-owned read of a live source's origin. */
export interface ViewerLiveRead extends Omit<ViewerRead, "kind"> {
  kind:
    | ViewerRead["kind"]
    | "index"
    | "detail"
    | "deployment"
    | "live"
    | "events"
    | "render"
    | "preview"
    | "stylesheet"
    | "font";
  /** Only render reads set request fields. */
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
}
export type ViewerLiveTransport = (read: ViewerLiveRead) => Promise<Response>;

type ViewerCommonProps = SelectionProps &
  PanelTabProps &
  ViewerEvents & {
    /** Interface appearance; omission means `auto`. */
    theme?: ViewerTheme;
    frameAdapter?: FrameAdapter;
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

export type MoklyViewerProps = SourceProps &
  ViewerCommonProps & { transport?: ViewerTransport };

export type MoklyLiveViewerProps = ViewerCommonProps & {
  index: Exclude<IndexSource, CatalogueReadModel>;
  live: ViewerLiveSource;
  baseUrl?: never;
  detail?: never;
  transport?: ViewerLiveTransport;
};
