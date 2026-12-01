# Embeddable Viewer API

Status: The element types and `transport` are not built yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the element types, and [Milestone 10](../../plans/element-inspection.md#milestone-10-host-transport-for-the-viewers-own-reads) adds `transport`.

These declarations define the props, event payloads, and imperative handle of
the [embeddable viewer contract](./mokly-viewer.md). The contract defines their
behavior and delivery rules.

```ts
import type { CSSProperties, ReactNode, Ref } from "react";
import type { CatalogueReadModel, EntryDetailV4 } from "@mokly/viewer";
import type { FrameAdapter, Box, FrameNavigation } from "@mokly/viewer";
import type { InstanceRef, ElementRef } from "@mokly/viewer";
import type { ViewerMarker, MarkerState } from "@mokly/viewer";

interface ViewerSelection {
  /** Entry path of any kind, including a variant; null is home. */
  screenPath: string | null;
  /** Exact removed record; absent for current content. */
  snapshotId?: string;
  view: "all" | "changes";
  viewport: "mobile" | "desktop" | "both";
  colorScheme: "light" | "dark";
  search: string;
  tags: readonly string[];
}
/** The catalogue index v9 as an object, or its absolute HTTP(S) URL. */
type IndexSource = CatalogueReadModel | string | URL;
type DetailResult = EntryDetailV4 | string | URL;
/** One entry detail v4, or its URL; a removed entry names its snapshot. */
type DetailSource = (
  entryPath: string,
  snapshotId?: string,
) => DetailResult | Promise<DetailResult>;
interface InstanceEvent {
  instance: InstanceRef | null;
  /** The element under the pointer, beside the instance. */
  element: ElementRef | null;
  boxes: readonly Box[];
  frame: { entryPath: string; stepIndex?: number };
}
interface ScreenNavigateEvent {
  screenPath: string;
  snapshotId?: string;
  fragment?: string;
  navigation?: FrameNavigation;
}
type PickTarget = "instance" | "element";
type PickEnd =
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
/** A read that the viewer makes itself, which a host transport carries. */
interface ViewerRead {
  url: URL;
  kind: "element-map" | "comparison" | "previous-version";
  signal: AbortSignal;
}
type ViewerTransport = (read: ViewerRead) => Promise<Response>;
type ViewerError = import("@mokly/viewer").ViewerError;
type ViewerTheme = "auto" | "light" | "dark";
interface ViewerSlots {
  topBarStart?: ReactNode;
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  railStart?: ReactNode;
  railEnd?: ReactNode;
  changesStart?: ReactNode;
  sidePanel?: { content: ReactNode; width: CSSProperties["width"] };
  stageOverlay?: { content: ReactNode; pointerEvents: "none" | "auto" };
  emptyState?: ReactNode;
}
interface MoklyViewerHandle {
  select(selection: Partial<ViewerSelection>): void;
  highlightInstance(instance: InstanceRef | null): Promise<void>;
  highlightInstances(instances: readonly InstanceRef[]): Promise<void>;
  highlightElements(elements: readonly ElementRef[]): Promise<void>;
  scrollToInstance(instance: InstanceRef): Promise<void>;
  scrollToElement(element: ElementRef): Promise<void>;
  startPick(target?: PickTarget): Promise<void>;
  cancelPick(): void;
}
interface MoklyViewerProps {
  index: IndexSource;
  detail: DetailSource;
  baseUrl?: string | URL;
  frameAdapter?: FrameAdapter;
  transport?: ViewerTransport;
  defaultSelection?: Partial<ViewerSelection>;
  selection?: ViewerSelection;
  theme?: ViewerTheme;
  onSelectionChange?: (selection: ViewerSelection) => void;
  markers?: readonly ViewerMarker[];
  onMarkerChange?: (states: readonly MarkerState[]) => void;
  slots?: ViewerSlots;
  onScreenNavigate?: (event: ScreenNavigateEvent) => void;
  onInstanceHover?: (event: InstanceEvent) => void;
  onInstanceClick?: (event: InstanceEvent) => void;
  onPickStart?: () => void;
  onPickEnd?: (event: PickEnd) => void;
  onError?: (error: ViewerError) => void;
  ref?: Ref<MoklyViewerHandle>;
}
```

`startPick()` without a target picks an instance. The
[element references contract](./mokly-element-references.md#element-reference)
defines `ElementRef`. The
[element selection contract](./mokly-viewer-element-selection.md#host-features)
defines the `element` of an event, the element pick, `highlightElements`, and
`scrollToElement`. The [host transport rules](./mokly-shell-fences.md#host-transport)
define `transport`.
