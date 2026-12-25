import { StrictMode, createRef } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

import {
  MoklyViewer,
  postMessageAdapter,
  sameOriginAdapter,
} from "@mokly/viewer";
import type {
  CatalogueReadModel,
  EntryDetailV6,
  MoklyViewerHandle,
  MoklyViewerProps,
  ViewerHostKey,
  ViewerSelection,
  ViewerTheme,
} from "@mokly/viewer";

import { CATALOGUE_INDEX_VERSION } from "../src/catalogue/index_reader.js";
import type { MarkerTarget } from "../src/shell/host_targets.js";

import { browserDetails } from "./browser_details.js";
import { harnessHostTab, type HarnessHostTab } from "./browser_host_tab.js";
import { installFrameHookHarness } from "./frame_hook_harness.js";

interface HostOptions {
  controlled?: boolean;
  accept?: boolean;
  strict?: boolean;
  cross?: boolean;
  slots?: boolean;
  source?: MoklyViewerProps["index"];
  defaultSelection?: Partial<ViewerSelection>;
  responsive?: boolean;
  topBarSlots?: boolean;
  /** With `topBarSlots`, also fill the top bar's centre slot. */
  topBarCenter?: boolean;
  /** The host's tabs of the right panel, in the strip's order. */
  hostTabs?: readonly HarnessHostTab[];
  /** Keys whose callbacks select one of the host's tabs. */
  hostKeys?: readonly (Omit<ViewerHostKey, "run"> & { tab: string })[];
}
interface Host {
  root: Root;
  props: MoklyViewerProps;
  details: Record<string, EntryDetailV6>;
  ref: { current: MoklyViewerHandle | null };
  events: { name: string; value: unknown }[];
  render(): void;
  setMarkers(markers: readonly MarkerTarget[]): void;
  setSelection(value: ViewerSelection): void;
  setTheme(theme: ViewerTheme): void;
  options: HostOptions;
}
const hosts = new Map<string, Host>();
const data = (
  window as unknown as {
    fixture: {
      index: CatalogueReadModel;
      details: {
        current: Record<string, EntryDetailV6>;
        removed: Record<string, EntryDetailV6>;
      };
      baseUrl: string;
    };
  }
).fixture;
const start = (id: string, options: HostOptions = {}) => {
  const element = document.createElement("section");
  element.id = id;
  element.style.cssText = options.responsive
    ? "height:900px;width:100%;position:relative;font-size:18px"
    : "height:900px;width:1200px;position:relative";
  if (options.responsive) document.body.style.margin = "0";
  document.body.append(element);
  const ref = createRef<MoklyViewerHandle>();
  const events: Host["events"] = [];
  const log = (name: string, value: unknown = null) => {
    events.push({ name, value });
  };
  const state: ViewerSelection = {
    screenPath: "home",
    view: "all",
    viewport: "mobile",
    colorScheme: "light",
    search: "",
    tags: [],
    ...options.defaultSelection,
  };
  const host: Host = {
    root: createRoot(element),
    options,
    ref,
    events,
    props: {} as MoklyViewerProps,
    details: structuredClone(data.details.current),
    render() {
      if (
        typeof host.props.index === "object" &&
        !(host.props.index instanceof URL) &&
        host.props.index.schemaVersion === CATALOGUE_INDEX_VERSION
      )
        host.details = browserDetails(host.props.index, host.details);
      const node = <MoklyViewer {...host.props} ref={ref} />;
      host.root.render(options.strict ? <StrictMode>{node}</StrictMode> : node);
    },
    setMarkers(markers) {
      host.props = {
        ...host.props,
        markers: markers.map((marker) => ({
          ...marker,
          content: (
            <button
              data-marker-content={marker.id}
              onClick={() => log("marker-click", marker.id)}
              style={{ pointerEvents: "auto" }}
            >
              {marker.id}
            </button>
          ),
        })),
      } as MoklyViewerProps;
      host.render();
    },
    setTheme(theme) {
      host.props = { ...host.props, theme } as MoklyViewerProps;
      host.render();
    },
    setSelection(value) {
      host.props = {
        ...host.props,
        selection: value,
        onSelectionChange: host.props.onSelectionChange!,
      } as MoklyViewerProps;
      host.render();
    },
  };
  const sourceNeedsBaseUrl =
    options.source === undefined ||
    (typeof options.source === "object" && !(options.source instanceof URL));
  host.props = {
    index: options.source ?? data.index,
    detail: (path: string, snapshotId?: string) =>
      snapshotId === undefined
        ? host.details[path]!
        : data.details.removed[snapshotId]!,
    ...(sourceNeedsBaseUrl
      ? { baseUrl: options.cross ? data.baseUrl : location.origin }
      : {}),
    frameAdapter: options.cross
      ? postMessageAdapter({ frameOrigin: data.baseUrl })
      : sameOriginAdapter(),
    ...(options.controlled
      ? { selection: state }
      : { defaultSelection: state }),
    onSelectionChange: (selection: ViewerSelection) => {
      log("selection", selection);
      if (options.accept) host.setSelection(selection);
    },
    onScreenNavigate: (event) => log("navigate", event),
    onInstanceHover: (event) => log("hover", event),
    onInstanceClick: (event) => log("click", event),
    onPickStart: () => log("pick-start"),
    onPickEnd: (event) => log("pick-end", event),
    onMarkerChange: (states) => log("markers", states),
    onPanelTabChange: (tab: string) => log("panel-tab", tab),
    onError: (error) => log("error", error),
  } as MoklyViewerProps;
  if (options.slots || options.topBarSlots)
    host.props.slots = {
      topBarStart: (
        <button
          onClick={() => log("slot")}
          style={options.responsive ? { width: 106 } : undefined}
        >
          Host start
        </button>
      ),
      ...(options.topBarCenter
        ? { topBarCenter: <button style={{ width: 60 }}>Centre</button> }
        : {}),
      topBarEnd: options.responsive ? (
        <button style={{ width: 76 }}>Host end</button>
      ) : (
        <span>Host end</span>
      ),
      ...(options.slots
        ? {
            railStart: <span>Rail start</span>,
            railEnd: <span>Rail end</span>,
            sidePanel: { content: <span>Side panel</span>, width: 240 },
            stageOverlay: {
              content: <span>Annotation</span>,
              pointerEvents: "none" as const,
            },
            emptyState: <p>Host home</p>,
          }
        : {}),
    };
  if (options.hostTabs)
    host.props.slots = {
      ...host.props.slots,
      hostTabs: options.hostTabs.map(harnessHostTab),
    };
  if (options.hostKeys)
    host.props.hostKeys = options.hostKeys.map((key) => ({
      ...key,
      run: () => {
        host.props.panelTab = key.tab;
        host.render();
        ref.current?.showPanel();
      },
    }));
  hosts.set(id, host);
  host.render();
  return host;
};
/** Host content that throws its error while it renders. */
function Thrower({ error }: { error: unknown }): ReactNode {
  throw error;
}
(window as unknown as { viewerHarness: unknown }).viewerHarness = {
  start,
  get: (id: string) => hosts.get(id),
  remove: (id: string) => {
    const host = hosts.get(id);
    host?.root.unmount();
    document.getElementById(id)?.remove();
  },
  hostTab: harnessHostTab,
  flush: (change: () => void) => flushSync(change),
  thrower: (error: unknown) => <Thrower error={error} />,
};
installFrameHookHarness();
