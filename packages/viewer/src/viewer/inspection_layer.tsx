/** Declarative masks and labels for registry-backed public viewer inspection. */

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import type { Box } from "@mokly/frame";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import type { ElementRef, InstanceRef } from "../host/types.js";
import type { FrameElementHighlight } from "../shell/frame_element_inspection.js";
import { frameInspectionMask } from "../shell/frame_inspection_mask.js";
import {
  frameEntryKeys,
  frameHasInstance,
  matchesFrameInstance,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { useShellRoot } from "../shell/root_context.js";
import { useLabelMeasures } from "../shell/use_label_measures.js";
import { useGeometryCycle } from "../shell/workspace_inspection_geometry.js";

import { ViewerElementHighlight } from "./inspection_element_highlight.js";
import {
  inspectionLabels,
  type InspectionTitles,
} from "./inspection_labels.js";

export type ViewerInspectionPresentation =
  | {
      instances: readonly InstanceRef[];
      kind: "instances";
    }
  | {
      kind: "elements";
      elements: readonly ElementRef[];
      frames: readonly FrameElementHighlight[];
    }
  | { kind: "pick" };

interface InspectionLayerProps {
  model: InspectionTitles;
  onError(error: unknown): void;
  /** A frame of an element highlight listed its layers again. */
  onRelisted(): void;
  onUnavailable(): void;
  onSelect(
    session: ShellFrameSession,
    key: string,
    boxes: readonly Box[],
  ): void;
  presentation?: ViewerInspectionPresentation;
  registry: ShellFrameRegistry;
}

/** Share the registry geometry schedulers with markers and workspace inspection. */
export function ViewerInspectionLayer(props: InspectionLayerProps) {
  if (props.presentation?.kind === "elements")
    return (
      <ViewerElementHighlight
        frames={props.presentation.frames}
        onError={props.onError}
        onRelisted={props.onRelisted}
        onUnavailable={props.onUnavailable}
        registry={props.registry}
      />
    );
  return (
    <InstanceInspectionLayer {...props} presentation={props.presentation} />
  );
}

function InstanceInspectionLayer({
  model,
  onError,
  onSelect,
  presentation,
  registry,
}: Omit<InspectionLayerProps, "presentation"> & {
  presentation:
    Exclude<ViewerInspectionPresentation, { kind: "elements" }> | undefined;
}) {
  const elements = useShellRoot()?.elements;
  const layer = useRef<HTMLDivElement>(null);
  const owner = useRef({});
  const demand = useRef<readonly ShellFrameSession[]>([]);
  const reported = useRef(new Set<number>());
  // The markers share the results of a frame, so each frame keeps the cycle
  // of the result that it had when it joined the presentation. A failure of
  // that cycle is not one of the presentation.
  const joined = useRef<{
    presentation: typeof presentation;
    cycles: ReadonlyMap<ShellFrameSession, number>;
  }>({ presentation: undefined, cycles: new Map() });
  const registryRevision = useSyncExternalStore(
    registry.subscribe.bind(registry),
    registry.snapshot,
    () => 0,
  );
  const current = presentation;
  // The canvas selection does not render this layer, so the layer measures
  // its name tag again after each change of the shell's page.
  const measures = useLabelMeasures({
    layer,
    selection: elements?.selection,
    watch: current !== undefined,
  });
  const sessions = useMemo(
    () =>
      current
        ? registry.inspection
            .visibleSessions()
            .filter((session) => sessionKeys(session, current).length > 0)
        : [],
    [current, registry, registryRevision],
  );
  demand.current = sessions;

  useEffect(() => {
    const root = elements?.root.current;
    if (!root) return;
    return registry.geometry.acquire(owner.current, root, () => demand.current);
  }, [elements, registry]);
  useGeometryCycle(registry.geometry, current !== undefined);

  useEffect(() => {
    const kept =
      joined.current.presentation === current
        ? joined.current.cycles
        : undefined;
    joined.current = {
      presentation: current,
      cycles: new Map(
        sessions.map((session) => [
          session,
          kept?.get(session) ?? registry.geometry.snapshot(session).cycle,
        ]),
      ),
    };
    if (sessions.length)
      void registry.geometry.refresh(sessions).catch(() => undefined);
  }, [current, registry, sessions]);

  useEffect(() => {
    for (const session of sessions) {
      const snapshot = registry.geometry.snapshot(session);
      if (
        snapshot.result?.kind !== "error" ||
        joined.current.cycles.get(session) === snapshot.cycle ||
        reported.current.has(snapshot.cycle)
      )
        continue;
      reported.current.add(snapshot.cycle);
      onError(snapshot.result.error);
    }
  });

  const measured = current
    ? sessions.map((session) => ({
        session,
        keys: sessionKeys(session, current),
      }))
    : [];
  const masks = layer.current
    ? measured.flatMap(({ session, keys }) => {
        const result = registry.geometry.snapshot(session).result;
        const mask =
          result?.kind === "ready"
            ? frameInspectionMask(
                session,
                result.boundaries,
                keys,
                layer.current!.getBoundingClientRect(),
                measures.marks,
              )
            : undefined;
        return mask ? [mask] : [];
      })
    : [];
  const labels =
    current && layer.current
      ? inspectionLabels(model, layer.current, measured, registry, measures)
      : [];
  measures.record(labels);
  return (
    <>
      <LabelLayer placement="root" ref={layer}>
        {labels.map((label) => (
          <HighlightLabel
            key={label.id}
            labelKey={label.id}
            left={label.left}
            onSelect={() => onSelect(label.session, label.key, label.boxes)}
            pointerEvents="auto"
            text={label.text}
            top={label.top}
          />
        ))}
      </LabelLayer>
      {masks.map(({ generation, ...mask }) => (
        <HighlightMask key={generation} {...mask} />
      ))}
    </>
  );
}

function sessionKeys(
  session: ShellFrameSession,
  presentation: Exclude<ViewerInspectionPresentation, { kind: "elements" }>,
): readonly string[] {
  if (session.usage.status !== "ready") return [];
  if (presentation.kind === "pick") return frameEntryKeys(session);
  return presentation.instances.flatMap((instance) =>
    matchesFrameInstance(session, instance) &&
    frameHasInstance(session, instance.key)
      ? [instance.key]
      : [],
  );
}
