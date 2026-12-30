import type { ReactNode, Ref } from "react";

import type {
  CatalogueReadModel,
  CatalogueReader,
  DetailSource,
  MarkerState,
  MoklyViewerHandle,
  PickEnd,
  RemoteCursor,
  RemoteSelection,
  StagePointer,
  StageSelection,
  StageViewEvent,
  ViewerError,
  ViewerHostKey,
  ViewerHostTab,
  ViewerLiveStart,
  ViewerLiveTransport,
  ViewerMarker,
  ViewerSourceChange,
  ViewerTransport,
} from "@mokly/viewer";

import type { CatalogueSource } from "./source-store";

/** Which of the package's two views the stage shows. */
export type ViewerView = "all" | "changes";

/** The catalogue viewport the package renders a screen at. */
export type ViewerViewport = "desktop" | "mobile" | "both";

/** The catalogue color scheme, independent of the app's own chrome theme. */
export type ViewerScheme = "light" | "dark";

/**
 * The package's interface appearance around its previews. The cloud always
 * names the app chrome's resolved scheme rather than the package's `auto`, so
 * the package chrome and the cloud controls in its slots never disagree.
 */
export type ViewerTheme = "light" | "dark";

/**
 * A logical cloud control that can occupy fallback and package chrome:
 * `threads` is the publication pill, which opens the palette's Threads tab,
 * and `newThread` is the + of the Threads panel.
 */
export type ViewerSlotName =
  | "projects"
  | "threads"
  | "newThread"
  | "history"
  | "share"
  | "account"
  | "cloud"
  | "more";

/** The typed form of the viewer's URL keys. */
export interface ViewerSelection {
  view: ViewerView;
  /** The catalogue entry: a screen, page, flow, component or variant path. */
  screen?: string;
  /**
   * The package's opaque 64-hex identity of the removed record `screen` names,
   * present only while the reader looks at that previous version.
   */
  snapshotId?: string;
  viewport: ViewerViewport;
  scheme: ViewerScheme;
  search: string;
  tags: readonly string[];
}

/**
 * The cloud chrome the package renders: the controls of its top bar, the
 * Threads panel over its catalogue, and the Mokly check in its Changes
 * section. An absent slot draws nothing.
 */
export interface ViewerSlots {
  /**
   * The Threads panel, at the top of the package's left panel, or alone
   * beside a stage with no catalogue.
   */
  threads?: ReactNode;
  /** The other people who have the project open, before the actions. */
  people?: ReactNode;
  project?: ReactNode;
  publication?: ReactNode;
  /** The cloud of the machine behind the open reference, before History. */
  cloud?: ReactNode;
  history?: ReactNode;
  share?: ReactNode;
  /** The reader's avatar and the account menu it opens. */
  account?: ReactNode;
  /** The compact composition of project, history, share and the account. */
  more?: ReactNode;
  /**
   * The Mokly check of a pull request's publication with a comparison, which
   * the package's Changes section shows under its heading. The cloud's own
   * bar draws no Changes section, so it never draws the check.
   */
  check?: ReactNode;
  /**
   * The Comments tab, which the package's right panel lists after Browse
   * and Inspect, before the Agent tab. The cloud's own bar has no
   * right panel, so it never draws it.
   */
  comments?: ViewerHostTab;
  /**
   * The prompt of a running pick of a part, which stands in the publication
   * pill's place, while the compact bar hides More.
   */
  pick?: ReactNode;
  /**
   * The Agent tab, which the package's right panel lists after Browse,
   * Inspect, Changes and Comments. The cloud's own bar has no right panel, so
   * it never draws it.
   */
  agent?: ViewerHostTab;
  /**
   * The cover over the preview, in the package's stage overlay, while an
   * agent branch's stage shows its start branch's screens dimmed.
   */
  cover?: ReactNode;
  /**
   * The compact bar's note of the reference's newer commit, in the package's
   * stage overlay, above the dock of a phone and the canvas controls.
   */
  note?: ReactNode;
}

/**
 * What the stage draws of the other readers of the project, and what it
 * reports of the reader's pointer, view and selection.
 */
export interface ViewerPresence {
  /** Hear each change of `canvas()`; returns the function that stops. */
  subscribe: (listener: () => void) => () => void;
  canvas: () => {
    cursors: readonly RemoteCursor[];
    selections: readonly RemoteSelection[];
    readers: readonly CatalogueReader[];
  };
  stagePointer: (pointer: StagePointer | null) => void;
  stageViewChange: (event: StageViewEvent) => void;
  stageSelectionChange: (selection: StageSelection | null) => void;
  /** The mounted viewer's handle, or null once it unmounts. */
  stage: (handle: MoklyViewerHandle | null) => void;
}

/** What the stage shows; only `ready` mounts a catalogue. */
export type ViewerStatus = "ready" | "loading" | "unpublished" | "unavailable";

/** A publication whose index the host has read. */
interface HostedPublication {
  kind: "publication";
  /** The publication origin and the credential policy of every read. */
  source: CatalogueSource;
  /** The catalogue index v11 copy the package is given as an object. */
  index: CatalogueReadModel;
  /** The host's own entry detail reads, one identity per source. */
  detail: DetailSource;
  transport?: ViewerTransport;
}

interface HostedLiveScreens {
  kind: "live";
  origin: string;
  transport: ViewerLiveTransport;
  onError: (error: ViewerError) => void;
  onSourceFailure?: (error: ViewerError) => void;
}

/** The catalogue the package may mount after the stage confirms access. */
export type HostedCatalogue = HostedPublication | HostedLiveScreens;

/**
 * The boundary between the cloud and `@mokly/viewer`. It is controlled: the
 * route owns the selection, the host renders the bar from the slots it is
 * given and the stage from the catalogue it has read, and reports every
 * change back.
 */
export interface ViewerHostProps {
  /** The read catalogue, present once the stage can mount it. */
  catalogue?: HostedCatalogue;
  /** The complete controlled selection the route read from the address. */
  selection: ViewerSelection;
  /** The package's proposal, which the route writes to the address. */
  onSelectionChange?: (next: ViewerSelection) => void;
  /** The app chrome's resolved scheme, which the package's interface takes. */
  theme: ViewerTheme;
  /** What the stage shows; only `ready` mounts a catalogue. */
  status: ViewerStatus;
  /** The in-stage card for every status other than `ready`. */
  stageMessage?: ReactNode;
  /**
   * The five cloud actions and More, which the bar composes into the
   * package's three top-bar slots.
   */
  slots?: ViewerSlots;
  /** Keep the fallback mounted while one of its slot activations concludes. */
  holdReady?: boolean;
  /** The other readers that the stage draws; absent while the reader takes no part. */
  presence?: ViewerPresence;
  /**
   * The right panel's tab: the tab that the host names for one render, such
   * as the Agent tab after a start, and each tab that the panel shows.
   */
  panel?: { tab: string | undefined; onChange: (tab: string) => void };
  /**
   * Receives the package's handle once it shows the catalogue, such as for
   * opening the right panel's sheet.
   */
  viewerRef?: Ref<MoklyViewerHandle>;
  /** The cloud's keys, which the package's key sheet lists in its Project group. */
  hostKeys?: readonly ViewerHostKey[];
  /**
   * Takes the search keys, ⌘K, Ctrl+K and `/`, where the package hears them,
   * in place of the catalogue's search, such as to open the command
   * palette.
   */
  onSearchKey?: () => void;
  /** The host's markers on the stage, such as the pins of comments. */
  markers?: readonly ViewerMarker[];
  onMarkerChange?: (states: readonly MarkerState[]) => void;
  onPickStart?: () => void;
  onPickEnd?: (event: PickEnd) => void;
  sourceTag?: object;
  onSourceChange?: (event: ViewerSourceChange) => void;
  onSourceClear?: () => void;
  /** Hears each view of the stage, beside the presence's report. */
  onStageView?: (event: StageViewEvent) => void;
  /** Hears each selection of the stage, beside the presence's report. */
  onStageSelection?: (selection: StageSelection | null) => void;
  /**
   * The start of the live screens of the stored screens' commit, which the
   * package gets while it shows stored screens.
   */
  liveStart?: ViewerLiveStart;
}

/** The selection a route falls back to before any URL state is read. */
export const defaultSelection: ViewerSelection = {
  view: "all",
  viewport: "both",
  scheme: "light",
  search: "",
  tags: [],
};
