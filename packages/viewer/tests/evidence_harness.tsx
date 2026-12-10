/** Production bridge harness for retained evidence, markers, and inspection. */

import { createRoot } from "react-dom/client";

import { postMessageAdapter, sameOriginAdapter } from "@mokly/frame";
import type {
  CatalogueReadModel,
  CatalogueUsage,
  EntryDetailV5,
} from "@mokly/model";

import {
  detailKey,
  type DetailRequest,
} from "../src/catalogue/detail_fences.js";
import { holdDetail } from "../src/catalogue/held_details.js";
import type { ShellCatalogueView } from "../src/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import type { LoadedIndex } from "../src/catalogue/sources.js";
import type {
  ElementRef,
  InstanceRef,
  MarkerState,
  PickTarget,
  ViewerMarker,
  ViewerSelection,
} from "../src/host/types.js";
import type { ComparisonEnvironment } from "../src/shell/comparison_context.js";
import type { MarkerPlacement } from "../src/shell/marker_store.js";
import { ShellStoreProvider } from "../src/shell/store.js";
import { hostRoute } from "../src/shell/store_host_routes.js";
import { viewRoute } from "../src/shell/store_initial.js";
import { viewerShellEnvironment } from "../src/viewer/environment.js";

import { evidenceAdapter } from "./evidence_frame_adapter.js";
import { EvidenceRuntime } from "./evidence_runtime.js";
import { heldDocumentKey } from "./held_document_key.js";

export type EvidenceStatus = "ready" | "empty" | "pending" | "unavailable";

export type EvidenceViewport = "mobile" | "desktop";

export interface EvidenceFrames {
  cancelPick(): void;
  highlight(instance: InstanceRef | null): Promise<void>;
  highlightInstances(instances: readonly InstanceRef[]): Promise<void>;
  startPick(target?: PickTarget): Promise<void>;
}

export interface EvidenceProbe {
  frames: EvidenceFrames;
  instance: InstanceRef;
  instances: readonly InstanceRef[];
  /** The document key of each Light view, which its element map names. */
  documentKeys: Readonly<Record<EvidenceViewport, string>>;
  events: string[];
  /** The element of the latest pick end that selected an element. */
  pickedElement?: ElementRef;
  calls: string[];
  mounts: number;
  updates: number;
  markerErrors: number;
  markerPlacements: readonly MarkerPlacement[];
  markerStates: readonly MarkerState[];
  hold?: "highlight" | "list";
  geometryDuringHighlight: boolean;
  geometryDuringList: boolean;
  waiting: boolean;
  release(): void;
  outcome?: string;
  setMarkers(instances?: readonly InstanceRef[]): void;
  update(viewport: EvidenceViewport, evidence?: EvidenceStatus): void;
}

export interface EvidenceRuntimeProbe extends EvidenceProbe {
  setMarkersState?: (markers: readonly ViewerMarker[]) => void;
  setUsage?: (viewport: EvidenceViewport, usage: CatalogueUsage) => void;
}

/** Mount the new registry owners with the same observable fixture controls. */
export function startEvidenceHarness(
  index: CatalogueReadModel,
  details: readonly (readonly [DetailRequest, EntryDetailV5])[],
  origin: string,
  cross: boolean,
  sibling: "ready" | "pending" | "unavailable",
): EvidenceProbe {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const model = shellCatalogueModel(
    index,
    new Map(
      details.map(([request, detail]) => [
        detailKey(request),
        holdDetail(request, detail),
      ]),
    ),
  );
  const home = model.screens[0]!;
  const original = home.views.map((view) => ({ ...view }));
  const mobile = original.find((view) => view.viewport === "mobile")!;
  if (mobile.usage.status !== "ready")
    throw new Error("Expected ready fixture");
  const instances = original
    .filter((view) => view.colorScheme === "light")
    .map((view): InstanceRef => {
      if (view.usage.status !== "ready")
        throw new Error("Expected ready fixture");
      return {
        screenPath: home.path,
        viewport: view.viewport,
        colorScheme: view.colorScheme,
        key: view.usage.instances.find((instance) => instance.id === "action")!
          .key,
      };
    });
  let revision = 0;
  const documentKeys = Object.fromEntries(
    original
      .filter((view) => view.colorScheme === "light")
      .map((view) => [view.viewport, heldDocumentKey(view)]),
  ) as Record<EvidenceViewport, string>;
  const probe: EvidenceRuntimeProbe = {
    frames: emptyFrames,
    instance: instances[0]!,
    instances,
    documentKeys,
    events: [],
    calls: [],
    mounts: 0,
    updates: 0,
    markerErrors: 0,
    markerPlacements: [],
    markerStates: [],
    geometryDuringHighlight: false,
    geometryDuringList: false,
    waiting: false,
    release: () => undefined,
    setMarkers(values = [probe.instance]) {
      probe.setMarkersState?.(
        values.map((instance, index) => ({
          id: `marker-${index}`,
          instance,
          content: null,
        })),
      );
    },
    update(viewport, evidence = "ready") {
      revision += 1;
      const usage = evidenceUsage(original, viewport, evidence, revision);
      probe.setUsage?.(viewport, usage);
    },
  };
  const selected = cross
    ? postMessageAdapter({ frameOrigin: origin })
    : sameOriginAdapter();
  const adapter = evidenceAdapter(selected, probe);
  const baseUrl = cross ? origin : location.origin;
  const loaded: LoadedIndex = { index, root: new URL("/", baseUrl) };
  // The frames read the element maps of their documents from the catalogue.
  const comparisonEnvironment: ComparisonEnvironment = {
    baseUrl: loaded.root,
    delivery: () => ({ kind: "pinned", comparisonUrl: null }),
    fetch: (input, init) => fetch(input, init),
  };
  const selection: ViewerSelection = {
    colorScheme: "light",
    screenPath: home.path,
    search: "",
    tags: [],
    view: "all",
    viewport: "both",
  };
  const initial = Object.fromEntries(
    original.map((view) => [
      view.viewport,
      view.viewport === "desktop" && sibling !== "ready"
        ? ({ status: sibling } satisfies CatalogueUsage)
        : (view.usage as CatalogueUsage),
    ]),
  ) as Record<EvidenceViewport, CatalogueUsage>;
  createRoot(root).render(
    <ShellStoreProvider
      comparisonEnvironment={comparisonEnvironment}
      context={{ embedded: true }}
      embeddedHost={viewerShellEnvironment(
        loaded,
        selection,
        false,
        () => ({}),
        () => undefined,
      )}
      frameAdapter={adapter}
      frameBaseUrl={loaded.root}
      index={index}
      initialDetails={details}
      interactive
      route={(catalogue) =>
        viewRoute(catalogue, hostRoute(catalogue, selection).view)
      }
    >
      <EvidenceRuntime
        home={home}
        initial={initial}
        loaded={loaded}
        probe={probe}
        views={original}
      />
    </ShellStoreProvider>,
  );
  return probe;
}

/**
 * Build one evidence update. The frame hook ignores a usage of equal value,
 * so a ready update is the next revision of the view's usage: the same
 * instance keys and ranges, which keep the frame's targets, and a new prop
 * value on the `action` instance. A status update must differ from the
 * frame's current status.
 */
function evidenceUsage(
  views: readonly ShellCatalogueView[],
  viewport: EvidenceViewport,
  status: EvidenceStatus,
  revision: number,
): CatalogueUsage {
  if (status === "ready") {
    const usage = structuredClone(
      views.find((view) => view.viewport === viewport)!.usage,
    ) as CatalogueUsage;
    if (usage.status !== "ready") throw new Error("Expected ready fixture");
    const action = usage.instances.find(({ id }) => id === "action")!;
    action.props = { ...action.props, revision: ["string", String(revision)] };
    action.propsKey = `${action.propsKey}:${revision}`;
    return usage;
  }
  if (status === "empty")
    return { status: "ready", instances: [], slots: [], ranges: [] };
  return { status };
}

const emptyFrames: EvidenceFrames = {
  cancelPick: () => undefined,
  highlight: async () => undefined,
  highlightInstances: async () => undefined,
  startPick: async () => undefined,
};
