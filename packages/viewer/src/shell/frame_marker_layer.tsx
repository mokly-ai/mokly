/** Declarative host marker content backed by registry-owned frame geometry. */

import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { viewerFailures } from "../host/failures.js";
import type { ViewerEvents, ViewerMarker } from "../host/types.js";

import { runCleanup } from "./cleanup.js";
import { ShellFrameMarkers } from "./frame_markers.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { readMarkerTargets } from "./host_targets.js";
import type { MissingViewCause } from "./marker_cause.js";
import { MarkerLayer } from "./marker_layer.js";
import { MarkerReveal } from "./marker_reveal.js";
import { MarkerStore } from "./marker_store.js";
import { useShellRoot } from "./root_context.js";
import { StagePresenceContext } from "./stage_presence.js";

interface MarkerRuntime {
  dispose(): void;
  sync(): void;
  update(markers: readonly ViewerMarker[]): void;
}

/** Render host marker React nodes while frame sessions supply placement only. */
export function ShellFrameMarkerLayer({
  markers,
  missingView,
  onError,
  onMarkerChange,
}: {
  markers: readonly ViewerMarker[];
  missingView: MissingViewCause;
  onError?: ViewerEvents["onError"];
  onMarkerChange?: ViewerEvents["onMarkerChange"];
}) {
  const shellRoot = useShellRoot();
  const elements = shellRoot?.elements;
  const root = shellRoot?.element;
  const registry = useOptionalShellFrameRegistry();
  const presence = useContext(StagePresenceContext);
  const [store] = useState(() => new MarkerStore());
  const localLayer = useRef<HTMLDivElement>(null);
  const layer = elements?.markers ?? localLayer;
  const runtime = useRef<MarkerRuntime | undefined>(undefined);
  const active = useRef(false);
  const latestMarkers = useRef(markers);
  const callbacks = useRef<ViewerEvents>(markerEvents(onError, onMarkerChange));
  callbacks.current = markerEvents(onError, onMarkerChange);
  latestMarkers.current = markers;
  const latestMissing = useRef(missingView);
  latestMissing.current = missingView;
  const [report] = useState(() =>
    viewerFailures(
      () => callbacks.current,
      () => active.current,
    ),
  );

  useLayoutEffect(() => {
    const markerLayer = layer.current;
    if (!registry || !markerLayer || !root) return;
    active.current = true;
    const geometry = registry.geometry;
    const owner = new ShellFrameMarkers(
      root,
      registry,
      () => registry.inspection.visibleSessions(),
      store,
      () => callbacks.current,
      (error) => report(error, "markers"),
      () => layer.current,
      (scope) => latestMissing.current(scope),
    );
    const reveal = new MarkerReveal(
      registry,
      (id) => owner.part(id),
      (frame, point) => presence?.showPoint(frame, point),
    );
    const changed = () => {
      owner.changed();
      reveal.changed();
    };
    const sync = () => {
      registry.refreshGeometry();
      changed();
    };
    const releaseGeometry = geometry.acquire(
      owner,
      root,
      owner.demandInstances,
    );
    const unsubscribeGeometry = geometry.subscribe(changed);
    let releaseElements: (() => void) | undefined;
    const unsubscribeRegistry = registry.subscribe(sync);
    const detachReveal = presence?.attachMarkers((id) => reveal.show(id));
    let disposed = false;
    const current: MarkerRuntime = {
      sync,
      update(next) {
        const targets = readMarkerTargets(next);
        if (targets.list.some((target) => "element" in target)) {
          releaseElements ??= acquireMarkerElementGeometry(
            registry,
            owner,
            root,
            changed,
          );
        } else {
          releaseElements?.();
          releaseElements = undefined;
        }
        owner.update(targets);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        active.current = false;
        runCleanup([
          () => detachReveal?.(),
          () => reveal.dispose(),
          unsubscribeRegistry,
          unsubscribeGeometry,
          releaseGeometry,
          () => releaseElements?.(),
          () => owner.dispose(),
          () => store.set([]),
        ]);
      },
    };
    runtime.current = current;
    try {
      initializeMarkerRuntime(current, latestMarkers.current);
    } catch (error) {
      if (runtime.current === current) runtime.current = undefined;
      throw error;
    }
    return () => {
      if (runtime.current === current) runtime.current = undefined;
      current.dispose();
    };
  }, [layer, presence, registry, report, root, store]);

  useLayoutEffect(() => runtime.current?.sync());
  useEffect(() => runtime.current?.update(markers), [markers]);

  return <MarkerLayer layerRef={layer} markers={markers} store={store} />;
}

function acquireMarkerElementGeometry(
  registry: NonNullable<ReturnType<typeof useOptionalShellFrameRegistry>>,
  owner: ShellFrameMarkers,
  root: HTMLElement,
  changed: () => void,
): () => void {
  const { elementGeometry } = registry;
  const release = elementGeometry.acquireElements(
    owner,
    root,
    owner.demandElements,
  );
  const unsubscribe = elementGeometry.subscribe(changed);
  return () => runCleanup([unsubscribe, release]);
}

/** Start marker callbacks only after every cleanup owner is registered. */
export function initializeMarkerRuntime(
  runtime: MarkerRuntime,
  markers: readonly ViewerMarker[],
): void {
  try {
    runtime.sync();
    runtime.update(markers);
  } catch (error) {
    try {
      runtime.dispose();
    } catch {
      // Preserve the host callback exception that interrupted initialization.
    }
    throw error;
  }
}

function markerEvents(
  onError: ViewerEvents["onError"],
  onMarkerChange: ViewerEvents["onMarkerChange"],
): ViewerEvents {
  return {
    ...(onError ? { onError } : {}),
    ...(onMarkerChange ? { onMarkerChange } : {}),
  };
}
