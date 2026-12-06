# Embeddable Viewer API

These declarations define the props, event payloads, and imperative handle of
the [embeddable viewer contract](./mokly-viewer.md). The contract defines their
behavior and delivery rules, and the [host tab](#host-tab) section below defines
the host tab of the right panel.

```ts
import type { CSSProperties, ReactNode, Ref } from "react";
import type { CatalogueReadModel, EntryDetailV4 } from "@mokly/viewer";
import type { FrameAdapter, Box, FrameNavigation } from "@mokly/viewer";
import type { InstanceRef, ViewerMarker, MarkerState } from "@mokly/viewer";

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
  boxes: readonly Box[];
  frame: { entryPath: string; stepIndex?: number };
}
interface ScreenNavigateEvent {
  screenPath: string;
  snapshotId?: string;
  fragment?: string;
  navigation?: FrameNavigation;
}
type PickEnd =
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
type ViewerError = import("@mokly/viewer").ViewerError;
type ViewerTheme = "auto" | "light" | "dark";
/** Inspect, Changes, or the host tab. */
type ViewerPanelTab = "inspect" | "changes" | "host";
interface ViewerHostTab {
  label: string;
  icon: ReactNode;
  content: ReactNode;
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
  scrollToInstance(instance: InstanceRef): Promise<void>;
  startPick(): Promise<void>;
  cancelPick(): void;
  showPanel(tab: ViewerPanelTab): void;
}
/** An object index needs its `baseUrl`; a URL index takes none. */
type SourceProps = { detail: DetailSource } & (
  | { index: CatalogueReadModel; baseUrl: string | URL }
  | { index: Exclude<IndexSource, CatalogueReadModel>; baseUrl?: never }
);
/** A host that gives `selection` also gives `onSelectionChange`. */
type SelectionProps =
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
/** A host that gives `panelTab` also gives `onPanelTabChange`. */
type PanelTabProps =
  | {
      panelTab: ViewerPanelTab;
      onPanelTabChange: (tab: ViewerPanelTab) => void;
    }
  | {
      panelTab?: never;
      onPanelTabChange?: (tab: ViewerPanelTab) => void;
    };
type MoklyViewerProps = SourceProps &
  SelectionProps &
  PanelTabProps & {
    frameAdapter?: FrameAdapter;
    theme?: ViewerTheme;
    markers?: readonly ViewerMarker[];
    onMarkerChange?: (states: readonly MarkerState[]) => void;
    slots?: ViewerSlots;
    onScreenNavigate?: (event: ScreenNavigateEvent) => void;
    onInstanceHover?: (event: InstanceEvent) => void;
    onInstanceClick?: (event: InstanceEvent) => void;
    onPickStart?: () => void;
    onPickEnd?: (event: PickEnd) => void;
    onPanelShownChange?: (shown: boolean) => void;
    onError?: (error: ViewerError) => void;
    ref?: Ref<MoklyViewerHandle>;
  };
```

## Host Tab

`slots.hostTab` adds one host tab to the right panel. Without it, the panel
has no host tab. `panelTab`, `onPanelTabChange` and `showPanel` name it
`"host"`.

- The strip lists the host tab last, after Inspect and Changes, with its
  `label`. The tab follows the keys and the look of the strip that the
  [inspector design](./mokly-component-inspector-design.md) defines.
- The tab's body holds `content` as a host slot. As in every slot, the shell
  never reaches into its DOM or event handlers, and the package's rules do not
  style it, so the content keeps the host's own look and focus marks.
- In the compact layout, the panel's sheet holds the host tab too. While the
  host tab is the current tab, the dock's control for the current tab draws
  `icon` and `label`, and it opens the sheet on the host tab.
- `panelTab` names the current tab. A host that gives `panelTab` also gives
  `onPanelTabChange`, and it controls the tab: the reader's choice of another
  tab in the strip, also in the sheet, emits `onPanelTabChange` with the
  chosen tab, and the panel shows that tab when the host passes it. The
  current tab is the tab that the panel shows, also while `panelTab` names
  a tab that the entry does not have. A press on the current tab emits
  nothing, a choice of a tab that the panel does not have, such as `"host"`
  without a host tab, does nothing, and the dock's control opens the sheet
  on the current tab without a choice. Without `panelTab`, the viewer keeps
  the tab and emits `onPanelTabChange` at each change. A value that names no
  tab of the panel shows Inspect.
- `showPanel(tab)` chooses `tab` as the reader's choice in the strip does,
  and in the compact layout it also opens the panel's sheet. Each call opens
  the sheet again after the reader closed it. While no entry shows, the
  viewer has no panel, so the call only chooses the tab.
- `onPanelShownChange` reports each change of whether the right panel
  shows: in the wide layout while an entry shows, and in the compact layout
  while its sheet is open. Before the first call, the panel does not show.
  While the viewer loads or replaces its contents, or shows no entry, the
  panel does not show either. So a host control can show that its tab is in
  view. A value that the callback throws stays the host's, as for every
  host callback.
- The host tab stays current through in-shell navigation, because every
  destination has it. Its `content` can mount again when the reader opens
  another entry, so a host keeps the state that must outlast an entry, such
  as a draft or a scroll position, in its own app.
- While the host tab is current, a click on a frame selects the element, as
  in Inspect, and the host tab stays current, as the
  [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) rules
  say.

Decision: a host tab in the right panel, beside `sidePanel`, so that a host
panel can share the right panel and leave the canvas its room. The host tab
has the fixed name `"host"`, rather than an ID that the host chooses, because
the panel holds one host tab and a chosen ID could name Inspect or Changes.
A control of the host opens the panel through `showPanel`, and hears whether
it shows through `onPanelShownChange`, rather than owning the sheet's state,
so the viewer keeps one sheet state for the dock, the pill and the host. Decision: the content's state lives with the host, rather
than the viewer keeping the content mounted across entries, because each
entry draws its own right panel and the host already owns what its tab
shows.
