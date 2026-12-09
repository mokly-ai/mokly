import type { CSSProperties, ReactNode, Ref } from "react";

import type { Box, FrameAdapter, FrameNavigation } from "@mokly/frame";
import type { CatalogueReadModel } from "@mokly/model";

import type { DetailSource, IndexSource } from "../catalogue/sources.js";

import type { ViewerLiveSource } from "./live_source.js";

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
/** `"inspect"`, `"changes"`, or the `id` of the host tab. */
export type ViewerPanelTab = string;
/** The host's own tab of the right panel, which the strip lists last. */
export interface ViewerHostTab {
  /** The tab's name in `panelTab` and `onPanelTabChange`. */
  id: string;
  label: string;
  /** The glyph that the compact dock draws before the label. */
  icon: ReactNode;
  /** The tab's body, which a host slot holds. */
  content: ReactNode;
  /**
   * The right panel's width while the tab is current, in CSS pixels, such as
   * 440. Below the 73.75rem panel step the panel is 28px narrower, as
   * Inspect's 312px narrows to 284px, and the compact layout's sheet ignores
   * it. Without a positive finite number the panel keeps Inspect's width.
   */
  width?: number;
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
  /** One host tab of the right panel, after Inspect and Changes. */
  hostTab?: ViewerHostTab;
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
}
export interface ViewerEvents {
  onSelectionChange?: (selection: ViewerSelection) => void;
  onScreenNavigate?: (event: ScreenNavigateEvent) => void;
  onInstanceHover?: (event: InstanceEvent) => void;
  onInstanceClick?: (event: InstanceEvent) => void;
  onPickStart?: () => void;
  onPickEnd?: (event: PickEnd) => void;
  onMarkerChange?: (states: readonly MarkerState[]) => void;
  /**
   * Hears each tab of the right panel that the reader chooses, and while the
   * viewer keeps the tab, each change of it.
   */
  onPanelTabChange?: (tab: ViewerPanelTab) => void;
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
 * The catalogue index v10 as an object with its artifact origin, or its
 * absolute HTTP(S) URL. A live source needs a URL index on its origin.
 */
export type SourceProps = { detail: DetailSource } & (
  | { index: CatalogueReadModel; baseUrl: string | URL }
  | {
      index: Exclude<IndexSource, CatalogueReadModel>;
      baseUrl?: never;
      live?: ViewerLiveSource;
    }
);

/**
 * Appearance of the interface around previews. `auto` follows the reader's
 * preferred color scheme and remains independent of preview selection.
 */
export type ViewerTheme = "auto" | "dark" | "light";

/** Credentials for the embedded viewer's artifact requests. */
export type ViewerCredentials = "omit" | "include";

export type MoklyViewerProps = SourceProps &
  SelectionProps &
  PanelTabProps &
  ViewerEvents & {
    /** Interface appearance; omission means `auto`. */
    theme?: ViewerTheme;
    /** Artifact request credentials. The default is `omit`. */
    credentials?: ViewerCredentials;
    frameAdapter?: FrameAdapter;
    markers?: readonly ViewerMarker[];
    slots?: ViewerSlots;
    ref?: Ref<MoklyViewerHandle>;
  };
