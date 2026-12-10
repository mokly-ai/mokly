/** Mounted frames and inspection controls used by the evidence harness. */

import type { RefObject } from "react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { CatalogueUsage } from "@mokly/model";

import type {
  ShellCatalogueScreen,
  ShellCatalogueView,
} from "../src/catalogue/scoped_types.js";
import type { LoadedIndex } from "../src/catalogue/sources.js";
import type {
  MoklyViewerHandle,
  MoklyViewerProps,
  ViewerMarker,
} from "../src/host/types.js";
import { ElementRefs } from "../src/shell/element_refs.js";
import { FrameStageContext } from "../src/shell/frame_layout_context.js";
import { ShellFrameMarkerLayer } from "../src/shell/frame_marker_layer.js";
import { useShellRoot } from "../src/shell/root_context.js";
import { ViewerHostBridge } from "../src/viewer/host_bridge.js";

import type {
  EvidenceRuntimeProbe,
  EvidenceViewport,
} from "./evidence_harness.js";
import { RegistryHarnessFrame } from "./frame_registry_harness.js";
import { heldDocumentKey } from "./held_document_key.js";

export function EvidenceRuntime({
  home,
  initial,
  loaded,
  probe,
  views,
}: {
  home: ShellCatalogueScreen;
  initial: Record<EvidenceViewport, CatalogueUsage>;
  loaded: LoadedIndex;
  probe: EvidenceRuntimeProbe;
  views: readonly ShellCatalogueView[];
}) {
  const shell = useShellRoot();
  const localRoot = useRef<HTMLDivElement>(null);
  const root = shell?.elements.root ?? localRoot;
  const [stages] = useState(
    () => new ElementRefs<EvidenceViewport, HTMLDivElement>(),
  );
  const handle = useRef<MoklyViewerHandle>(null);
  const failureOwner = useRef({});
  const navigationEnd = useRef<(() => void) | undefined>(undefined);
  const [usages, setUsages] = useState(initial);
  const [markers, setMarkers] = useState<readonly ViewerMarker[]>([]);
  const callbacks = useRef<MoklyViewerProps>({
    baseUrl: loaded.root,
    index: loaded.index,
    detail: () => Promise.reject(new Error("The harness holds its details.")),
    defaultSelection: {
      colorScheme: "light",
      screenPath: home.path,
      viewport: "both",
    },
    onError: () => probe.events.push("error"),
    onInstanceClick: ({ instance }) => {
      if (instance) probe.events.push(`click:${instance.viewport}`);
    },
    onInstanceHover: ({ instance }) => {
      if (instance) probe.events.push(`hover:${instance.viewport}`);
    },
    onPickEnd: (end) => {
      probe.events.push(`end:${end.reason}`);
      if ("element" in end) probe.pickedElement = end.element;
    },
    onPickStart: () => probe.events.push("start"),
  });
  probe.frames = {
    cancelPick: () => handle.current?.cancelPick(),
    highlight: (instance) => requiredHandle(handle).highlightInstance(instance),
    highlightInstances: (instances) =>
      requiredHandle(handle).highlightInstances(instances),
    startPick: (target) => requiredHandle(handle).startPick(target),
  };
  probe.setMarkersState = setMarkers;
  probe.setUsage = (viewport, usage) =>
    flushSync(() =>
      setUsages((current) => ({ ...current, [viewport]: usage })),
    );
  const selected = views.filter((view) => view.colorScheme === "light");
  // One identity for each view, because a new one mounts its frame again.
  const [identities] = useState(
    () =>
      new Map(
        selected.map((view) => [
          view.viewport,
          { kind: "document", documentKey: heldDocumentKey(view) } as const,
        ]),
      ),
  );
  return (
    <div
      className="mokly-viewer"
      data-mokly-shell=""
      ref={shell?.ref ?? root}
      style={{ height: 320, position: "relative", width: 800 }}
      tabIndex={-1}
    >
      <style>
        {
          "[data-mokly-marker-layer]{position:absolute;inset:0;pointer-events:none}"
        }
      </style>
      {selected.map((view) => (
        <FrameStageContext
          key={view.viewport}
          value={stages.ref(view.viewport)}
        >
          <div
            data-workspace-preview=""
            ref={stages.ref(view.viewport)}
            style={{ display: "inline-block", height: 300, width: 390 }}
          >
            <RegistryHarnessFrame
              elementMapIdentity={identities.get(view.viewport)}
              entry={home}
              onEvent={() => undefined}
              usage={usages[view.viewport]}
              view={view}
            />
          </div>
        </FrameStageContext>
      ))}
      <ShellFrameMarkerLayer
        markers={markers}
        onError={() => probe.markerErrors++}
        onMarkerChange={(states) => {
          probe.markerStates = states;
          probe.markerPlacements = states.map(({ id, status }) => ({
            id,
            status,
          }));
        }}
      />
      <ViewerHostBridge
        callbacks={callbacks}
        failureOwner={failureOwner.current}
        handleRef={handle}
        navigationEnd={navigationEnd}
        replaced={sourceReplaced}
        root={root}
      />
    </div>
  );
}

function requiredHandle(
  handle: RefObject<MoklyViewerHandle | null>,
): MoklyViewerHandle {
  if (!handle.current) throw new Error("Expected the production viewer handle");
  return handle.current;
}

function sourceReplaced(): boolean {
  return false;
}
