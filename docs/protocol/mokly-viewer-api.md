# Embeddable Viewer API

Status: A `panelTab` value that names a built-in tab that the entry does not offer, such as Changes on an entry without a comparison, shows Browse rather than Inspect, which the follow-up item for the Changes request (`plans/follow-ups/panel-tab-changes-request-shows-browse.md`) fixes. A press on a catalogue link that a host tab's content draws through a portal still opens the entry in the viewer, which the follow-up item for portal links (`plans/follow-ups/host-portal-links-open-entries.md`) fixes.

These declarations define the props, event payloads, and imperative handle of
the [embeddable viewer contract](./mokly-viewer.md). The sections below define
[host tabs](#host-tab) and [showing the panel](#show-the-panel).
The [live source contract](./mokly-viewer-live.md) defines `live` and `serveLiveSource`.
The [presence contract](./mokly-viewer-presence.md) defines the stage and reader props.

```ts
import type { CSSProperties, JSX, ReactNode, Ref } from "react";
import type { CatalogueReadModel, EntryDetailV5 } from "@mokly/viewer";
import type { FrameAdapter, Box, FrameNavigation } from "@mokly/viewer";
import type { InstanceRef, ElementRef, ElementMatch } from "@mokly/viewer";
import type {
  CatalogueReader,
  MarkerState,
  RemoteCursor,
  RemoteSelection,
  StagePointer,
  StageSelection,
  StageView,
  StageViewEvent,
  StageViewOptions,
  ViewerLiveSource,
  ViewerLiveTransport,
  ViewerMarker,
} from "@mokly/viewer";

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
  kind: "comparison" | "previous-version";
  signal: AbortSignal;
}
type ViewerTransport = (read: ViewerRead) => Promise<Response>;
type ViewerError = import("@mokly/viewer").ViewerError;
type ViewerTheme = "auto" | "light" | "dark";
/** "browse", "inspect", "changes", or the `id` of a host tab. */
type ViewerPanelTab = string;
interface ViewerHostTab {
  id: string;
  label: string;
  icon: ReactNode;
  content: ReactNode;
  sheetHeight?: "compact" | "expanded";
}
interface ViewerSlots {
  topBarStart?: ReactNode;
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  railStart?: ReactNode;
  railEnd?: ReactNode;
  changesStart?: ReactNode;
  statusEnd?: ReactNode;
  hostTabs?: readonly ViewerHostTab[];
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
  setStageView(view: StageView, options?: StageViewOptions): void;
  showPanel(): void;
}
type SourceProps = { detail: DetailSource } & (
  | { index: CatalogueReadModel; baseUrl: string | URL }
  | { index: string | URL; baseUrl?: never }
);
type ViewerCommonProps = {
  frameAdapter?: FrameAdapter;
  defaultSelection?: Partial<ViewerSelection>;
  selection?: ViewerSelection;
  theme?: ViewerTheme;
  onSelectionChange?: (selection: ViewerSelection) => void;
  markers?: readonly ViewerMarker[];
  onMarkerChange?: (states: readonly MarkerState[]) => void;
  slots?: ViewerSlots;
  panelTab?: ViewerPanelTab;
  onPanelTabChange?: (tab: ViewerPanelTab) => void;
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
};
type MoklyViewerProps = SourceProps &
  ViewerCommonProps & {
    transport?: ViewerTransport;
  };
type MoklyLiveViewerProps = ViewerCommonProps & {
  live: ViewerLiveSource;
  index: string | URL;
  baseUrl?: never;
  detail?: never;
  transport?: ViewerLiveTransport;
};
declare function MoklyViewer(props: MoklyLiveViewerProps): JSX.Element | null;
declare function MoklyViewer(
  props: MoklyLiveViewerProps | MoklyViewerProps,
): JSX.Element | null;
declare function MoklyViewer(props: MoklyViewerProps): JSX.Element | null;
```

`startPick()` without a target picks an instance. The
[element references contract](./mokly-element-references.md#element-reference)
defines `ElementRef`, the description of an element, and `ElementMatch`. The
[element selection contract](./mokly-viewer-element-selection.md#host-features)
defines the `element` of an event, the element pick, `highlightElements`, and
`scrollToElement`. The [host transport rules](./mokly-shell-fences.md#host-transport)
define `transport`.

## Host Tab

`slots.hostTabs` adds the host's own tabs to the right panel, each a host tab.
Without it, or with an empty list, the panel has no host tab.

- The strip lists the host tabs after Browse, Inspect and Changes, in the
  list's order, each with its `label`, and with the keys, the look and the
  overflow of the [inspector design](./mokly-component-inspector-design.md#right-panel)'s strip.
- With no entry, such as on the catalogue's home or a missing route, the
  right panel holds the host tabs alone. Without a host tab, it has no panel.
  Decision: the host tabs stay in reach on every view, not only beside an
  entry, so that a host's own tab, such as an agent's session, shows at once.
- Each `id` names one tab, and the viewer refuses no list. A host tab whose
  `id` is `browse`, `inspect`, `changes` or an earlier host tab's is left out,
  with one browser console warning for each such `id`, in every build:
  `Mokly viewer: the host tab "{id}" is left out, because an earlier tab of the right panel has this id.`
  Decision: left out with a warning, not refused, so a host's mistake never
  stops the viewer and `panelTab` names one tab.
- Each tab's body holds its `content` as a host slot. As in every slot, the
  shell never reaches into its DOM or event handlers, and the package's rules
  do not style it, so the content keeps the host's own look and focus marks.
- A host tab keeps the right panel's
  [width](./mokly-shell-canvas-stage.md#right-panel-width) and its separator,
  as every tab does. A change of the current tab never changes the panel's
  width.
- In the compact layout, the panel's sheet holds the host tabs too. While a
  host tab is current, the dock's control for the current tab draws that
  tab's `icon` and `label`, and it opens the sheet on that tab.
- `sheetHeight`, `compact` or `expanded`, is the height of the panel's sheet
  while its tab is current. The sheet takes it when it opens on the tab, when
  the tab becomes current in the open sheet, also from another host tab, and
  when the value changes while the sheet shows the tab. Between these, the
  reader's drag or press on the grabber holds. A tab without `sheetHeight`
  keeps the sheet's height, and the sheet opens on it at its compact height.
- `panelTab` names the current tab. A host that gives `panelTab` also gives
  `onPanelTabChange`, and it controls the tab: a choice of the reader in the
  strip, the sheet or the dock emits `onPanelTabChange` with the chosen tab,
  and the panel shows that tab when the host passes it. Without `panelTab`,
  the viewer keeps the tab and emits `onPanelTabChange` at each change. A
  value that names no tab of the panel shows Inspect, the Browse tab for an
  entry without Inspect, or the first host tab with no entry.
- A host tab stays current through in-shell navigation, because every
  destination has it. While any host tab is current, a click on a frame
  follows the [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) rules.

Decision 2800 A, by Cal on 2026-12-10: a host names any tab through
`panelTab` and adds more than one tab of its own, not `panelTab` for one host
tab alone, nor no prop for the tab, so a host's control opens any tab. Host
tabs share the right panel, beside `sidePanel`, so the canvas keeps its room.

Decision by Cal on 2026-12-16: the right panel has one width for all its
tabs, which the reader sets with the panel's separator, not a width that each
host tab sets. Reason: the separator belongs to the panel, not to a tab, so a
tab switch never changes the width or hides the separator.

Decision: the sheet follows a change of `sheetHeight` down as well as up, not
only up, so that the stage shows again once the host's content no longer
needs the room. The reader's own height holds until the next change.

## Show The Panel

`showPanel()` shows the right panel on its current tab. Without a call, the
panel's sheet stays closed until the reader opens it.

- In the compact layout, while the view has a panel, the call opens the
  panel's sheet. When the catalogue's sheet is open, the panel's sheet takes its
  place, because one sheet opens at a time.
- The sheet opens at its compact height, or at the current host tab's
  `sheetHeight`. A panel sheet that is open already keeps its height.
- In the full layout the panel shows already, and a view without a panel
  has nothing to show, so the call does nothing.

Decision: one required method that opens the sheet, not props that control
whether the sheet is open and expanded, so that a host can show the panel
after an action of its own, such as a start, and the viewer keeps the
sheet's state for every tab. It is not optional, so no host guards the call.
