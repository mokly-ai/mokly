import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { Box } from "@mokly/frame";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import type { FrameElementHighlight } from "../shell/frame_element_inspection.js";
import { elementName } from "../shell/frame_element_targets.js";
import { frameHighlightMask } from "../shell/frame_inspection_mask.js";
import type { ShellFrameRegistry } from "../shell/frame_registry.js";
import { useShellRoot } from "../shell/root_context.js";
import { useDrawnSelection } from "../shell/use_label_measures.js";

import { inspectionLabelPosition } from "./inspection_label_position.js";

/**
 * Present element measurements with the existing masks and labels. The masks
 * leave the canvas selection's marks clear of their scrim.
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
  // The canvas selection does not render this layer, so the layer reads the
  // selection again after each change of the shell's page.
  const { marks } = useDrawnSelection({
    selection: shell?.elements.selection,
    watch: true,
  });
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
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
  const failedCheck = useSyncExternalStore(
    registry.elements.subscribe,
    () =>
      frames.some(({ session }) => {
        const state = registry.elements.getState(session);
        return state.kind === "unavailable" && state.reason === "check";
      }),
    () => false,
  );
  const demand = useMemo(
    () => new Map(frames.map(({ session, numbers }) => [session, numbers])),
    [frames],
  );
  useEffect(() => {
    if (!root) return;
    const release = geometry.acquireElements(owner.current, root, () => demand);
    const unsubscribe = geometry.subscribe(setCycle);
    void geometry.refresh([...demand.keys()]).catch(() => undefined);
    return () => {
      unsubscribe();
      release();
    };
  }, [demand, geometry, root]);
  useEffect(() => {
    if (!mounted || failedCheck) {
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

  const origin =
    mounted && !failedCheck ? layer?.getBoundingClientRect() : undefined;
  const labels: { id: string; text: string; left: number; top: number }[] = [];
  const masks = origin
    ? frames.flatMap(({ session, map, numbers, boundaries }) => {
        const result = geometry.snapshot(session).result;
        const measured =
          result?.kind === "ready" &&
          [...numbers].every((number) =>
            result.boundaries.some(({ element }) => element === number),
          )
            ? result.boundaries.filter(({ element }) => numbers.has(element))
            : boundaries;
        const boxes: Box[] = [];
        for (const boundary of measured) {
          boxes.push(...boundary.boxes);
          const first = boundary.boxes[0];
          const position =
            first && inspectionLabelPosition(session.element, first, origin);
          if (position)
            labels.push({
              ...position,
              id: JSON.stringify([session.generation, boundary.element]),
              text: elementName(map, boundary.element),
            });
        }
        const mask = frameHighlightMask(session, boxes, origin, marks);
        return mask ? [mask] : [];
      })
    : [];
  return (
    <>
      <LabelLayer placement="root" ref={setLayer}>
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
