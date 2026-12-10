# Embeddable Viewer API

These declarations define the props, event payloads, and imperative handle of
the [embeddable viewer contract](./mokly-viewer.md). The contract defines their
behavior and delivery rules. The [host tab](#host-tab) section below defines
the host tab of the right panel, and [show the panel](#show-the-panel) defines
how a host opens the panel's sheet. The [live source contract](./mokly-viewer-live.md)
defines `live` and `serveLiveSource`.

```ts
import type { CSSProperties, JSX, ReactNode, Ref } from "react";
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
/** The catalogue index v10 as an object, or its absolute HTTP(S) URL. */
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
interface ViewerLiveRead extends Omit<ViewerRead, "kind"> {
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
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
}
type ViewerLiveTransport = (read: ViewerLiveRead) => Promise<Response>;
type ViewerError = import("@mokly/viewer").ViewerError;
/** An opaque Serve on another origin; only `serveLiveSource` makes one. */
type ViewerLiveSource = import("@mokly/viewer").ViewerLiveSource;
declare function serveLiveSource(options: {
  origin: string | URL;
}): ViewerLiveSource;
type ViewerTheme = "auto" | "light" | "dark";
/** "browse", "inspect", "changes", or the `id` of the host tab. */
type ViewerPanelTab = string;
interface ViewerHostTab {
  id: string;
  label: string;
  icon: ReactNode;
  content: ReactNode;
  width?: number;
  sheetHeight?: "compact" | "expanded";
}
interface ViewerSlots {
  topBarStart?: ReactNode;
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  railStart?: ReactNode;
  railEnd?: ReactNode;
  changesStart?: ReactNode;
  hostTab?: ViewerHostTab;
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
defines `ElementRef`. The
[element selection contract](./mokly-viewer-element-selection.md#host-features)
defines the `element` of an event, the element pick, `highlightElements`, and
`scrollToElement`. The [host transport rules](./mokly-shell-fences.md#host-transport)
define `transport`.

## Host Tab

`slots.hostTab` adds one host tab to the right panel. Without it, the panel
has no host tab.

- The strip lists the host tab last, after Browse, Inspect and Changes, with its
  `label`. The tab follows the keys and the look of the strip that the
  [inspector design](./mokly-component-inspector-design.md) defines.
- The tab's body holds `content` as a host slot. As in every slot, the shell
  never reaches into its DOM or event handlers, and the package's rules do not
  style it, so the content keeps the host's own look and focus marks.
- While the host tab is the current tab, the right panel is `width` CSS pixels
  wide. Below the 73.75rem
  [panel step](./mokly-shell-device-chrome.md#responsive-behavior), it narrows
  by 28px, as it does for the other tabs. The
  [stage](./mokly-shell-canvas-stage.md#canvas) keeps clear of the panel at
  these widths. When `width` is absent or is not a finite positive number, the
  host tab does not change the panel's width. In the
  [compact layout](./mokly-shell-device-chrome.md#compact-layout), `width`
  does not apply: the host tab does not change the width of the panel's
  sheet.
- In the compact layout, the panel's sheet holds the host tab too. While the
  host tab is the current tab, the dock's control for the current tab draws
  `icon` and `label`, and it opens the sheet on the host tab.
- `sheetHeight`, `compact` or `expanded`, is the height of the panel's sheet
  in the compact layout while the host tab is current. The sheet takes it when it opens on the host
  tab, when the host tab becomes current in the open sheet, and when the
  value changes while the sheet shows the host tab. Between these, the
  reader's drag or press on the grabber holds. The other tabs keep the
  sheet's height. When `sheetHeight` is absent, the host tab does not change
  the sheet's height, and the sheet opens at its compact height.
- `panelTab` names the current tab. A host that gives `panelTab` also gives
  `onPanelTabChange`, and it controls the tab: a choice of the reader in the
  strip, the sheet or the dock emits `onPanelTabChange` with the chosen tab,
  and the panel shows that tab when the host passes it. Without `panelTab`,
  the viewer keeps the tab and emits `onPanelTabChange` at each change. A
  value that names no tab of the panel shows Inspect, or the Browse tab for
  an entry without Inspect.
- The host tab stays current through in-shell navigation, because every
  destination has it.
- While the host tab is current, a click on a frame selects the element, as
  in Inspect, and the host tab stays current, as the
  [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) rules
  say. For an entry without Inspect, the canvas follows the Browse tab's
  rules.

Decision: a host tab in the right panel, beside `sidePanel`, so that a host
panel can share the right panel and leave the canvas its room. The host
selects the tab through `panelTab`, so that a control of the host can open
the panel on it. As for `sidePanel`, the host chooses the panel's width for
its tab, not the viewer through a fixed wider panel or a named size. One
number keeps the host tab the same amount wider than Inspect on each side of
the step.

Decision: the sheet follows a change of `sheetHeight` down as well as up, not
only up, so that the stage shows again once the host's content no longer
needs the room. The reader's own height holds until the next change.

## Show The Panel

`showPanel()` shows the right panel on its current tab. Without a call, the
panel's sheet stays closed until the reader opens it.

- In the compact layout, while an entry shows, the call opens the panel's
  sheet. When the catalogue's sheet is open, the panel's sheet takes its
  place, because one sheet opens at a time.
- The sheet opens at its compact height, or at the host tab's `sheetHeight`
  while the host tab is current. A panel sheet that is open already keeps
  its height.
- In the full layout the panel shows already, and with no entry there is no
  panel, so the call does nothing.

Decision: one method that opens the sheet, not props that control whether
the sheet is open and expanded, so that a host can show the panel after an
action of its own, such as a start, and the viewer keeps the sheet's state
for every tab.
