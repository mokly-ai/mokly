/** Registry-backed component inspection for the React workspace. */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { listenForShellKeys } from "./canvas_input.js";
import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import { workspaceFrameSessions } from "./frame_instances.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import { useShellRoot } from "./root_context.js";
import {
  useWorkspaceInspectionGeometry,
  workspaceSessionSignature,
} from "./workspace_inspection_geometry.js";
import {
  workspaceHighlightLabels,
  WorkspaceInspectionOverlay,
} from "./workspace_inspection_labels.js";
import {
  endsHighlight,
  focusAfterHighlight,
  inspectionAvailability,
  presentWorkspaceInspection,
  receiveWorkspaceFrameEvent,
  workspaceInspectionKeys,
  type WorkspaceInspectionInput,
  type WorkspaceInspectionResult,
} from "./workspace_inspection_runtime.js";

/**
 * Own the workspace's highlight: the masks and labels of the instances that
 * each shown frame's view owns, and their geometry refreshes. A press of a
 * label selects its instance through `onLabel`. While the Browse tab shows,
 * the registry's highlight modes, which the right panel tells which tab
 * shows, keep every highlight's frames in mode `off`. Escape ends the
 * highlight, also an Escape that a frame forwards. In the Browse tab it
 * returns focus to the switch. In another tab focus stays, unless a label
 * that goes with the highlight has it: focus then moves to the right
 * panel's selected tab.
 */
export function useWorkspaceInspection(
  input: WorkspaceInspectionInput,
): WorkspaceInspectionResult {
  const registry = useOptionalShellFrameRegistry();
  const subscribe = useCallback(
    (listener: () => void) => registry?.subscribe(listener) ?? (() => {}),
    [registry],
  );
  const snapshot = useCallback(() => registry?.snapshot() ?? 0, [registry]);
  const revision = useSyncExternalStore(subscribe, snapshot, () => 0);
  const inspection = registry?.inspection;
  const subscribeInspection = useCallback(
    (listener: () => void) => inspection?.subscribe(listener) ?? (() => {}),
    [inspection],
  );
  const inspectionSnapshot = useCallback(
    () => inspection?.getSnapshot().active?.id ?? 0,
    [inspection],
  );
  const activeInspection = useSyncExternalStore(
    subscribeInspection,
    inspectionSnapshot,
    () => 0,
  );
  const sessions = useMemo(
    () =>
      registry
        ? workspaceFrameSessions(registry.values(), input.data, input.views)
        : [],
    [input.data, input.views, registry, revision],
  );
  const [highlighting, setHighlighting] = useState(false);
  const [presentationFailed, setPresentationFailed] = useState(false);
  const demanded = useRef<readonly ShellFrameSession[]>([]);
  const claim = useRef<ShellInspectionClaim | undefined>(undefined);
  const mounted = useRef(true);
  const elements = useShellRoot()?.elements;
  // The shell root keeps the layer, which the sheet pan also measures.
  const ownLayer = useRef<HTMLDivElement>(null);
  const labelLayer = elements?.labelLayer ?? ownLayer;
  const latest = useRef({ input, registry, sessions, highlighting });
  const workspaceHighlighting = Boolean(
    highlighting &&
    claim.current?.id === activeInspection &&
    inspection?.current(claim.current),
  );
  const baseAvailability = inspectionAvailability(input, sessions);
  const availability = presentationFailed
    ? {
        available: false,
        reason: "Component inspection is unavailable for this view.",
      }
    : baseAvailability;
  latest.current = {
    input,
    registry,
    sessions,
    highlighting: workspaceHighlighting,
  };
  demanded.current =
    workspaceHighlighting && availability.available ? sessions : [];

  const clearPresentation = useCallback((focus: HTMLElement | null): void => {
    const currentClaim = claim.current;
    claim.current = undefined;
    latest.current.highlighting = false;
    setHighlighting(false);
    const state = latest.current;
    if (currentClaim) state.registry?.inspection.release(currentClaim);
    if (focus) focusAfterHighlight(focus);
  }, []);

  // Where focus goes after an Escape that ends the highlight, asked before
  // its labels go: the switch in the Browse tab, the panel's selected tab
  // while a label has focus elsewhere, and else nowhere.
  const escapeFocus = useCallback((): HTMLElement | null => {
    const current = latest.current.input;
    if (current.browse) return current.highlightRef.current;
    const layer = labelLayer.current;
    const focused = layer?.ownerDocument.activeElement;
    return focused && layer.contains(focused)
      ? (elements?.panelTab.current ?? null)
      : null;
  }, [elements]);

  const stop = useCallback(() => clearPresentation(null), [clearPresentation]);
  const toggle = useCallback(() => {
    const state = latest.current;
    if (state.highlighting) clearPresentation(null);
    else if (
      state.registry &&
      inspectionAvailability(state.input, state.sessions).available
    ) {
      claim.current = state.registry.inspection.claim("workspace");
      state.highlighting = true;
      setHighlighting(true);
    }
  }, [clearPresentation]);

  const root = input.workspaceRef.current;
  const sessionSignature = workspaceSessionSignature(sessions);
  const geometry = useWorkspaceInspectionGeometry(
    root,
    demanded,
    setPresentationFailed,
  );
  useEffect(
    () => setPresentationFailed(false),
    [input.data.entry.path, input.views, sessionSignature],
  );

  useEffect(() => {
    if (!highlighting) return;
    const currentClaim = claim.current;
    if (
      currentClaim &&
      currentClaim.id === activeInspection &&
      inspection?.current(currentClaim)
    )
      return;
    claim.current = undefined;
    latest.current.highlighting = false;
    setHighlighting(false);
  }, [activeInspection, highlighting, inspection]);

  useEffect(() => {
    if (!highlighting || !registry) return;
    const currentClaim = claim.current;
    if (!currentClaim || !registry.inspection.current(currentClaim)) return;
    if (!availability.available) {
      if (endsHighlight(availability)) clearPresentation(null);
      return;
    }
    const presentationClaim = registry.inspection.claim("workspace");
    claim.current = presentationClaim;
    const request = { claim: presentationClaim, registry, sessions };
    void registry.inspection
      .run(presentationClaim, (current) =>
        presentWorkspaceInspection(request, current, geometry),
      )
      .catch(() => {
        if (mounted.current && registry.inspection.current(presentationClaim)) {
          setPresentationFailed(true);
          clearPresentation(null);
        }
      });
  }, [
    availability.available,
    availability.reason,
    clearPresentation,
    highlighting,
    registry,
    sessionSignature,
    sessions,
  ]);

  useEffect(() => {
    if (!registry) return;
    return registry.inspection.subscribeEvents((session, event) => {
      if (!latest.current.sessions.includes(session)) return;
      receiveWorkspaceFrameEvent(event, latest.current.highlighting, () =>
        clearPresentation(escapeFocus()),
      );
    });
  }, [clearPresentation, escapeFocus, registry]);

  useEffect(() => {
    if (!root || !workspaceHighlighting) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      clearPresentation(escapeFocus());
    };
    // A frame in mode `off` forwards its Escape. The canvas's Escape hears
    // it after this root and must still find the highlight, so that it keeps
    // the selection and the active frame. The highlight ends after that.
    const forwarded = () =>
      queueMicrotask(() => {
        if (latest.current.highlighting) clearPresentation(escapeFocus());
      });
    root.addEventListener("keydown", escape);
    const stop = listenForShellKeys(root, (key) => {
      if (key === "escape") forwarded();
    });
    return () => {
      root.removeEventListener("keydown", escape);
      stop();
    };
  }, [clearPresentation, escapeFocus, root, workspaceHighlighting]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const currentClaim = claim.current;
      claim.current = undefined;
      if (currentClaim) registry?.inspection.release(currentClaim);
    };
  }, [registry]);

  const measured =
    workspaceHighlighting && availability.available
      ? sessions.flatMap((session) => {
          const result = geometry?.snapshot(session).result;
          return result?.kind === "ready"
            ? [
                {
                  boundaries: result.boundaries,
                  keys: workspaceInspectionKeys(session),
                  session,
                },
              ]
            : [];
        })
      : [];
  const labels = workspaceHighlightLabels(input.data, measured);
  return {
    available: availability.available,
    ...(availability.reason ? { reason: availability.reason } : {}),
    highlighting: workspaceHighlighting,
    toggle,
    stop,
    overlay: (
      <WorkspaceInspectionOverlay
        labels={labels}
        layerRef={labelLayer}
        measured={measured}
        onSelect={
          input.onLabel
            ? (label) =>
                latest.current.input.onLabel?.(label.session, label.key)
            : undefined
        }
      />
    ),
  };
}
