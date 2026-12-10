# Embeddable Viewer API

These declarations define the props, event payloads, and imperative handle of
the [embeddable viewer contract](./mokly-viewer.md). The contract defines their
behavior and delivery rules. The [viewer presence contract](./mokly-viewer-presence.md)
defines the stage callbacks, `setStageView`, and the props of other readers.

```ts
import type { CSSProperties, ReactNode, Ref } from "react";
import type { CatalogueReadModel, EntryDetailV5 } from "@mokly/viewer";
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
/** The catalogue index as an object, or its absolute HTTP(S) URL. */
type IndexSource = CatalogueReadModel | string | URL;
type DetailResult = EntryDetailV5 | string | URL;
/** One detail file, or its URL: a current family's file by the path of its
 * parent, or a removed entry's historical file by its path and snapshot. */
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
/** One canvas frame, named as an `InstanceRef` names its view. */
interface FrameRef {
  screenPath: string;
  /** The step of a use case; absent outside a use case. */
  stepIndex?: number;
  /** Absent for a reading frame, which has no viewport. */
  viewport?: "mobile" | "desktop";
  colorScheme: "light" | "dark";
}
/** The pointer on the stage, by the nearest frame that takes part. */
interface StagePointer {
  frame: FrameRef;
  /** The frame's document point nearest the pointer, in CSS pixels. */
  x: number;
  y: number;
  /** The pointer's offset from that point in screen pixels; 0 over the frame. */
  dx: number;
  dy: number;
}
/** The zoom, and the point of a frame under the stage's centre. */
interface StageView {
  zoom: number;
  frame: FrameRef;
  /** CSS pixels from the frame's top left; the point can be outside it. */
  x: number;
  y: number;
}
interface StageViewEvent {
  /** Null while the canvas holds no section or when the viewer ends its reports. */
  view: StageView | null;
  /** Whether the reader's own input moved the view. */
  reader: boolean;
}
interface StageViewOptions {
  exactFrame?: boolean;
}
/** The canvas selection: a frame, or the instance of `key` in it. */
interface StageSelection {
  frame: FrameRef;
  key?: string;
}
/** One of the palette's eight people colours. */
type PersonColorIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
interface ViewerPerson {
  /** Names the person across their tabs. */
  id: string;
  name: string;
  kind: "person" | "agent";
  color: PersonColorIndex;
}
interface RemoteCursor {
  /** Names the cursor, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  pointer: StagePointer;
}
interface RemoteSelection {
  /** Names the selection, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  selection: StageSelection;
}
interface CatalogueReader {
  person: ViewerPerson;
  /** The entry that the person reads. */
  screenPath: string;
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
  setStageView(view: StageView, options?: StageViewOptions): void;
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
  remoteCursors?: readonly RemoteCursor[];
  remoteSelections?: readonly RemoteSelection[];
  readers?: readonly CatalogueReader[];
  onStagePointer?: (pointer: StagePointer | null) => void;
  onStageViewChange?: (event: StageViewEvent) => void;
  onStageSelectionChange?: (selection: StageSelection | null) => void;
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
