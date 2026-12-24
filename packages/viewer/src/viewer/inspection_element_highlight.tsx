import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import type { FrameElementHighlight } from "../shell/frame_element_inspection.js";
import { frameHighlightMask } from "../shell/frame_inspection_mask.js";
import type { FrameLayers } from "../shell/frame_layers.js";
import type { ShellFrameRegistry } from "../shell/frame_registry.js";
import { useShellRoot } from "../shell/root_context.js";
import { useLabelMeasures } from "../shell/use_label_measures.js";

import { elementLabels } from "./inspection_labels.js";

/**
 * Present element measurements with the existing masks and labels. The masks
 * leave the marks of the canvas selection and of the hover outline clear of
 * their scrim, and a label gives way where the selection's name tag covers
 * it. A frame whose measurement failed draws nothing until its next good
 * one, and each cycle of failed measurements reports one error.
 */
export function ViewerElementHighlight({
  frames,
  onError,
  onRelisted,
  onUnavailable,
  registry,
}: {
  frames: readonly FrameElementHighlight[];
  onError(error: unknown): void;
  onRelisted(): void;
  onUnavailable(): void;
  registry: ShellFrameRegistry;
}) {
  const shell = useShellRoot();
  const root = shell?.element;
  // The layer state starts the first draw once the layer mounts, and the ref
  // gives the same layer to the label measures.
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const attachLayer = useCallback((element: HTMLDivElement | null) => {
    layerRef.current = element;
    setLayer(element);
  }, []);
  // The canvas selection does not render this layer, so the layer measures
  // the selection again after each change of the shell's page.
  const measures = useLabelMeasures({
    layer: layerRef,
    selection: shell?.elements.selection,
    watch: true,
  });
  const owner = useRef({});
  const reported = useRef(new Set<number>());
  const [, setTick] = useState(0);
  const geometry = registry.elementGeometry;
  const subscribeRegistry = useCallback(
    (listener: () => void) => registry.subscribe(listener),
    [registry],
  );
  const mounted = useSyncExternalStore(
    subscribeRegistry,
    () => {
      const sessions = registry.values();
      return frames.every(({ session }) => sessions.includes(session));
    },
    () => false,
  );
  // A failed list ends the highlight. Each new list matches it again, and so
  // does each new presentation whose frames another list already replaced.
  const listed = useSyncExternalStore(
    registry.elements.subscribe,
    () => newLayers(registry, frames),
    () => undefined,
  );
  useEffect(() => {
    if (listed && listed !== "failed") onRelisted();
  }, [frames, listed, onRelisted]);
  const lost = listed === "failed";
  const demand = useMemo(
    () => new Map(frames.map(({ session, elements }) => [session, elements])),
    [frames],
  );
  const latestDemand = useRef(demand);
  latestDemand.current = demand;
  useEffect(() => {
    if (!root) return;
    const release = geometry.acquireElements(
      owner.current,
      root,
      () => latestDemand.current,
    );
    // Frames of one cycle settle apart, so each notice renders, not each cycle.
    const unsubscribe = geometry.subscribe(() => setTick((tick) => tick + 1));
    return () => {
      unsubscribe();
      release();
    };
  }, [geometry, root]);
  // The publisher empties the shared measurements of each frame whose match
  // is new before the highlight shows. Joining a scheduler that a marker
  // already holds starts no read, so the layer reads those frames again,
  // which also gives such a marker its boxes. A frame that kept its match
  // keeps its measurements.
  const read = useRef<{
    frames: readonly FrameElementHighlight[];
    root?: HTMLElement;
  }>({ frames: [] });
  useEffect(() => {
    if (!root) return;
    const kept = read.current.root === root ? read.current.frames : [];
    read.current = { frames, root };
    const matched = frames.flatMap((frame) =>
      kept.includes(frame) ? [] : [frame.session],
    );
    if (matched.length) void geometry.refresh(matched).catch(() => undefined);
  }, [frames, geometry, root]);
  useEffect(() => {
    if (!mounted || lost) {
      onUnavailable();
      return;
    }
    for (const { session } of frames) {
      const { cycle, pending, result } = geometry.snapshot(session);
      if (pending || result?.kind !== "error" || reported.current.has(cycle))
        continue;
      reported.current.add(cycle);
      onError(result.error);
    }
  });

  const origin = mounted && !lost ? layer?.getBoundingClientRect() : undefined;
  // Each frame draws the scheduler's boxes once they hold every element of
  // the highlight, and the highlight's own boxes until then, unless the last
  // measurement failed.
  const measured = origin
    ? frames.flatMap(({ session, layers, elements, boundaries }) => {
        const result = geometry.snapshot(session).result;
        if (result?.kind === "error") return [];
        const complete =
          result?.kind === "ready" &&
          [...elements].every((element) =>
            result.boundaries.some((boundary) => boundary.element === element),
          );
        return [
          {
            boundaries: complete
              ? result.boundaries.filter(({ element }) => elements.has(element))
              : boundaries,
            layers,
            session,
          },
        ];
      })
    : [];
  const masks = measured.flatMap(({ boundaries, session }) => {
    const boxes = boundaries.flatMap((boundary) => boundary.boxes);
    const mask = frameHighlightMask(session, boxes, origin, measures.marks);
    return mask ? [mask] : [];
  });
  const labels = origin ? elementLabels(origin, measured, measures) : [];
  measures.record(labels);
  return (
    <>
      <LabelLayer placement="root" ref={attachLayer}>
        {labels.map(({ id, text, left, top }) => (
          <HighlightLabel
            key={id}
            interactive={false}
            labelKey={id}
            left={left}
            text={text}
            top={top}
          />
        ))}
      </LabelLayer>
      {masks.map(({ generation, ...mask }) => (
        <HighlightMask key={generation} {...mask} />
      ))}
    </>
  );
}

/**
 * `failed` when a frame of the highlight failed its last list, else the
 * layers of the first frame that listed other layers than the highlight
 * matched, else none. Each new list gives a new value.
 */
function newLayers(
  registry: ShellFrameRegistry,
  frames: readonly FrameElementHighlight[],
): "failed" | FrameLayers | undefined {
  let listed: FrameLayers | undefined;
  for (const { session, layers } of frames) {
    const state = registry.elements.getState(session);
    if (state.kind === "unavailable" && state.reason === "list")
      return "failed";
    if (state.kind === "ready" && state.layers !== layers)
      listed ??= state.layers;
  }
  return listed;
}
