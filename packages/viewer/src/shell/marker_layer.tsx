import { useMemo, useSyncExternalStore } from "react";
import type { Ref } from "react";

import {
  MarkerLayer as MarkerLayerView,
  type MarkerRecord,
} from "@mokly/ui/embedded-layout";

import type { ViewerMarker } from "../host/types.js";

import { sameMarkerTarget } from "./frame_marker_elements.js";
import { readMarkerTargets } from "./host_targets.js";
import type { MarkerStore } from "./marker_store.js";

interface MarkerLayerProps {
  layerRef?: Ref<HTMLDivElement>;
  markers: readonly ViewerMarker[];
  store: MarkerStore;
}

/**
 * React keeps host content declarative while the runtime supplies placement. A
 * placement that the viewer measured for an earlier target of its marker draws
 * nothing, so the content never stands at the place of another target.
 */
export function MarkerLayer({ layerRef, markers, store }: MarkerLayerProps) {
  const placements = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const current = useMemo(() => {
    const { list, uniqueIds } = readMarkerTargets(markers);
    // The runtime clears the placements of a list that repeats an id only after
    // this render, so the layer draws nothing for that list itself.
    if (!uniqueIds) return undefined;
    return new Map(
      // An entry without a usable id reads as one with an empty id, and never
      // draws, so it must not hide a marker whose id is empty.
      list.flatMap((target, index) =>
        "unavailable" in target
          ? []
          : [[target.id, { content: markers[index]?.content, target }]],
      ),
    );
  }, [markers]);
  return (
    <MarkerLayerView
      markers={placements.flatMap((placement): MarkerRecord[] => {
        const { id, rect, status, target } = placement;
        const marker = current?.get(id);
        return status === "visible" &&
          rect &&
          marker &&
          sameMarkerTarget(target, marker.target)
          ? [{ content: marker.content, id, rect }]
          : [];
      })}
      ref={layerRef}
    />
  );
}
