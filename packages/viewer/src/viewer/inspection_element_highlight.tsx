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
import type { ShellFrameRegistry } from "../shell/frame_registry.js";
import { useShellRoot } from "../shell/root_context.js";
import { useLabelMeasures } from "../shell/use_label_measures.js";

import { elementLabels } from "./inspection_labels.js";

/**
 * Present element measurements with the existing masks and labels. The masks
 * leave the canvas selection's marks clear of their scrim, and a label gives
 * way where the selection's name tag covers it.
 */
export function ViewerElementHighlight({
  frames,
  onError,
  onUnavailable,
  registry,
}: {
  frames: readonly FrameElementHighlight[];
  onError(error: unknown): void;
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
  const [, setCycle] = useState(0);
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
  // A failed list, or a list without a highlighted element, ends the highlight.
  const lost = useSyncExternalStore(
    registry.elements.subscribe,
    () =>
      frames.some(({ session, elements }) => {
        const state = registry.elements.getState(session);
        if (state.kind === "unavailable") return state.reason === "list";
        return (
          state.kind === "ready" &&
          [...elements].some((element) => !state.layers.positions.has(element))
        );
      }),
    () => false,
  );
  const demand = useMemo(
    () => new Map(frames.map(({ session, elements }) => [session, elements])),
    [frames],
  );
  useEffect(() => {
    if (!root) return;
    const release = geometry.acquireElements(owner.current, root, () => demand);
    const unsubscribe = geometry.subscribe(setCycle);
    // The highlight empties its frames' shared measurements before it shows.
    // Joining a scheduler that a marker already holds starts no read, so the
    // layer reads its frames again, which also gives such a marker its boxes.
    void geometry.refresh([...demand.keys()]).catch(() => undefined);
    return () => {
      unsubscribe();
      release();
    };
  }, [demand, geometry, root]);
  useEffect(() => {
    if (!mounted || lost) {
      onUnavailable();
      return;
    }
    for (const { session } of frames) {
      const { result, pending } = geometry.snapshot(session);
      if (pending) continue;
      if (result?.kind === "error") {
        onError(result.error);
        return;
      }
    }
  });

  const origin = mounted && !lost ? layer?.getBoundingClientRect() : undefined;
  // Each frame draws the scheduler's boxes once they hold every element of
  // the highlight, and the highlight's own boxes until then.
  const measured = origin
    ? frames.map(({ session, layers, elements, boundaries }) => {
        const result = geometry.snapshot(session).result;
        return {
          boundaries:
            result?.kind === "ready" &&
            [...elements].every((element) =>
              result.boundaries.some(
                (boundary) => boundary.element === element,
              ),
            )
              ? result.boundaries.filter(({ element }) => elements.has(element))
              : boundaries,
          layers,
          session,
        };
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
