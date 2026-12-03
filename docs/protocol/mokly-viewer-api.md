# Embeddable Viewer API

Status: A host control cannot open the compact layout's panel sheet yet. `panelTab` selects the tab, and the sheet stays closed until the reader opens it, until the [phone sheet item](../../plans/follow-ups/host-tab-cannot-open-the-phone-sheet.md) adds a way.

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
/** "inspect", "changes", or the `id` of the host tab. */
type ViewerPanelTab = string;
interface ViewerHostTab {
  id: string;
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
    onError?: (error: ViewerError) => void;
    ref?: Ref<MoklyViewerHandle>;
  };
```

## Host Tab

`slots.hostTab` adds one host tab to the right panel. Without it, the panel
has no host tab.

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
  chosen tab, and the panel shows that tab when the host passes it. A press
  on the current tab emits nothing, and the dock's control opens the sheet
  on the current tab without a choice. Without `panelTab`, the viewer keeps
  the tab and emits `onPanelTabChange` at each change. A value that names no
  tab of the panel shows Inspect.
- The host tab stays current through in-shell navigation, because every
  destination has it. Its `content` can mount again when the reader opens
  another entry, so a host keeps the state that must outlast an entry, such
  as a draft or a scroll position, in its own app.
- While the host tab is current, a click on a frame selects the element, as
  in Inspect, and the host tab stays current, as the
  [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) rules
  say.

Decision: a host tab in the right panel, beside `sidePanel`, so that a host
panel can share the right panel and leave the canvas its room. The host
selects the tab through `panelTab`, so that a control of the host can open
the panel on it. Decision: the content's state lives with the host, rather
than the viewer keeping the content mounted across entries, because each
entry draws its own right panel and the host already owns what its tab
shows.
