/** Declarative masks and labels for registry-backed public viewer inspection. */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { Box } from "@mokly/frame";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import type { ElementRef, InstanceRef } from "../host/types.js";
import type { FrameElementHighlight } from "../shell/frame_element_inspection.js";
import { SupersededFrameGeometry } from "../shell/frame_geometry.js";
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

import { ViewerElementHighlight } from "./inspection_element_highlight.js";
import { inspectionLabelPosition } from "./inspection_label_position.js";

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

/** The component records whose titles label inspected instances. */
interface InspectionTitles {
  components: readonly { path: string; title: string }[];
}

interface InspectionLabel {
  boxes: readonly Box[];
  id: string;
  key: string;
  left: number;
  session: ShellFrameSession;
  text: string;
  top: number;
}

interface InspectionLayerProps {
  model: InspectionTitles;
  onError(error: unknown): void;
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
  const [, setGeometryCycle] = useState(0);
  const registryRevision = useSyncExternalStore(
    registry.subscribe.bind(registry),
    registry.snapshot,
    () => 0,
  );
  const current = presentation;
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
    const geometry = registry.geometry;
    const release = geometry.acquire(owner.current, root, () => demand.current);
    const unsubscribe = geometry.subscribe(setGeometryCycle);
    return () => {
      unsubscribe();
      release();
    };
  }, [elements, registry]);

  useEffect(() => {
    if (!sessions.length) return;
    let current = true;
    void registry.geometry.refresh(sessions).catch((error: unknown) => {
      if (current && !(error instanceof SupersededFrameGeometry))
        onError(error);
    });
    return () => {
      current = false;
    };
  }, [onError, registry, sessions]);

  useEffect(() => {
    for (const session of sessions) {
      const snapshot = registry.geometry.snapshot(session);
      if (
        snapshot.result?.kind !== "error" ||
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
              )
            : undefined;
        return mask ? [mask] : [];
      })
    : [];
  const labels =
    current && layer.current
      ? inspectionLabels(model, layer.current, measured, registry)
      : [];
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

function inspectionLabels(
  model: InspectionTitles,
  layer: HTMLElement,
  measured: readonly {
    keys: readonly string[];
    session: ShellFrameSession;
  }[],
  registry: ShellFrameRegistry,
): readonly InspectionLabel[] {
  const origin = layer.getBoundingClientRect();
  return measured.flatMap(({ keys, session }) => {
    const result = registry.geometry.snapshot(session).result;
    const frame = session.element;
    if (result?.kind !== "ready" || session.usage.status !== "ready") return [];
    return keys.flatMap((key) => {
      const boundary = result.boundaries.find((item) => item.key === key);
      const boxes = boundary?.ranges.flatMap(({ boxes }) => boxes) ?? [];
      const box = boxes[0];
      const instance =
        session.usage.status === "ready"
          ? session.usage.instances.find((item) => item.key === key)
          : undefined;
      const position = box && inspectionLabelPosition(frame, box, origin);
      if (!position || !instance) return [];
      const component = model.components.find(
        (item) => item.path === instance.componentId,
      );
      return [
        {
          boxes,
          id: JSON.stringify([session.generation, key]),
          key,
          ...position,
          session,
          text: `${component?.title ?? "Component"} · ${instance.id}`,
        },
      ];
    });
  });
}
