/** Registry-backed component inspection for the React workspace. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";

import { useOwnedState } from "./entry_owner.js";
import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import { workspaceFrameSessions } from "./frame_instances.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import { canvasHighlightFocus, highlightDepths } from "./highlight_focus.js";
import { ObsoleteInspection } from "./inspection_work.js";
import { useShellRoot } from "./root_context.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import { WorkspaceHighlightOverlay } from "./workspace_highlight_overlay.js";
import {
  useWorkspaceInspectionGeometry,
  workspaceSessionSignature,
} from "./workspace_inspection_geometry.js";
import {
  endsHighlight,
  focusAfterHighlight,
  inspectionAvailability,
  presentWorkspaceInspection,
  receiveWorkspaceFrameEvent,
  type WorkspaceInspectionInput,
  type WorkspaceInspectionResult,
} from "./workspace_inspection_runtime.js";
import { useInspectionStores } from "./workspace_inspection_stores.js";

/**
 * Own the workspace's highlight: the masks and labels of the instances at
 * each shown frame's depth, and their geometry refreshes. Each frame draws
 * the instances that its view owns, except the frame that holds a nested
 * selection in Inspect, which `highlight_focus.ts` focuses; a change of a
 * frame's keys presents the highlight again. Every presentation runs under
 * the claim that the switch took, so it starts no new inspection operation
 * and cancels no other work of that operation, such as a Layers row's page
 * scroll; a newer presentation supersedes an older one. The workspace never
 * takes the claim back from a host's pick or highlight. A press of a label
 * selects its instance, with the label's copy, through `onLabel`. While the
 * Browse tab
 * shows, the registry's highlight modes, which the right panel tells which
 * tab shows, keep every highlight's frames in mode `off`. Escape ends the
 * highlight, also an Escape that a frame forwards. In the Browse tab it
 * returns focus to the switch. In another tab focus stays, unless a label
 * that goes with the highlight has it: focus then moves to the right panel's
 * selected tab.
 *
 * An entry without views, such as a page, has nothing to highlight. The hook
 * then hears no frame, keeps no geometry and takes no Escape, but it still
 * releases a highlight that was on when the last view went.
 */
export function useWorkspaceInspection(
  input: WorkspaceInspectionInput,
): WorkspaceInspectionResult {
  const registry = useOptionalShellFrameRegistry();
  const idle = input.views.length === 0;
  const heard = idle ? undefined : registry;
  const inspection = registry?.inspection;
  const { activeInspection, keptInspection, revision } =
    useInspectionStores(heard);
  const sessions = useMemo(
    () =>
      registry
        ? workspaceFrameSessions(registry.values(), input.data, input.views)
        : [],
    [input.data, input.views, registry, revision],
  );
  const [highlighting, setHighlighting] = useOwnedState(input.owner, false);
  const [presentationFailed, setPresentationFailed] = useOwnedState(
    input.owner,
    false,
  );
  const demanded = useRef<readonly ShellFrameSession[]>([]);
  const claim = useRef<ShellInspectionClaim | undefined>(undefined);
  const mounted = useRef(true);
  const elements = useShellRoot()?.elements;
  // The shell root keeps the layer, which the sheet pan also measures.
  const ownLayer = useRef<HTMLDivElement>(null);
  const labelLayer = elements?.labelLayer ?? ownLayer;
  const latest = useRef({ input, registry, sessions, highlighting });
  // The number of the newest presentation, which supersedes the older ones.
  const presentations = useRef(0);
  const focus = canvasHighlightFocus(input.canvas, registry);
  const depths = highlightDepths(sessions, focus);
  const workspaceHighlighting = Boolean(
    highlighting && claim.current && inspection?.shows(claim.current),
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

  const clearPresentation = useCallback(
    (focus: HTMLElement | null): void => {
      const currentClaim = claim.current;
      claim.current = undefined;
      latest.current.highlighting = false;
      setHighlighting(false);
      const state = latest.current;
      if (currentClaim) state.registry?.inspection.release(currentClaim);
      if (focus) focusAfterHighlight(focus);
    },
    [setHighlighting],
  );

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
  }, [clearPresentation, setHighlighting]);

  const root = input.workspaceRef.current;
  const sessionSignature = workspaceSessionSignature(sessions);
  const geometry = useWorkspaceInspectionGeometry(
    root,
    demanded,
    setPresentationFailed,
    !idle,
  );
  useEffect(
    () => setPresentationFailed(false),
    [input.data.entry.path, input.views, sessionSignature],
  );

  useEffect(() => {
    if (!highlighting) return;
    // The registry answers, because an entry without views hears no claim.
    if (claim.current && inspection?.shows(claim.current)) return;
    claim.current = undefined;
    latest.current.highlighting = false;
    setHighlighting(false);
  }, [activeInspection, highlighting, inspection, keptInspection]);

  useEffect(() => {
    if (!highlighting || !registry) return;
    const currentClaim = claim.current;
    if (!currentClaim || !registry.inspection.current(currentClaim)) return;
    if (!availability.available) {
      if (endsHighlight(availability)) clearPresentation(null);
      return;
    }
    const presentation = ++presentations.current;
    const newest = () => presentation === presentations.current;
    const request = { claim: currentClaim, focus, registry, sessions };
    void registry.inspection
      .run(currentClaim, (current) =>
        presentWorkspaceInspection(
          request,
          () => current() && newest(),
          geometry,
        ),
      )
      .catch((error: unknown) => {
        // A superseded presentation fails by design, and changes nothing.
        if (
          !(error instanceof ObsoleteInspection) &&
          mounted.current &&
          newest() &&
          registry.inspection.current(currentClaim)
        ) {
          setPresentationFailed(true);
          // The highlight before this one shows again.
          void registry.inspection.fail(currentClaim);
          claim.current = undefined;
          clearPresentation(null);
        }
      });
    // The keys of each frame's depth start a presentation, not the focus. The
    // claim that comes back after a newer operation failed starts one too.
  }, [
    activeInspection,
    availability.available,
    availability.reason,
    clearPresentation,
    depths,
    highlighting,
    registry,
    sessionSignature,
    sessions,
  ]);

  useEffect(() => {
    if (!heard) return;
    return heard.inspection.subscribeEvents((session, event) => {
      if (!latest.current.sessions.includes(session)) return;
      receiveWorkspaceFrameEvent(event, latest.current.highlighting, () =>
        clearPresentation(escapeFocus()),
      );
    });
  }, [clearPresentation, escapeFocus, heard]);

  const endHighlight = (target: EventTarget | null): boolean => {
    if (
      !latest.current.highlighting ||
      !(target instanceof Node) ||
      !input.workspaceRef.current?.contains(target)
    )
      return false;
    clearPresentation(escapeFocus());
    return true;
  };
  useShellKeyAction("endHighlight", idle ? undefined : endHighlight);

  // Another entry releases the old highlight's claim before the paint.
  const owner = useRef(input.owner);
  useLayoutEffect(() => {
    if (owner.current === input.owner) return;
    owner.current = input.owner;
    presentations.current += 1;
    if (claim.current) registry?.inspection.release(claim.current);
    claim.current = undefined;
  }, [input.owner, registry]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const currentClaim = claim.current;
      claim.current = undefined;
      if (currentClaim) registry?.inspection.release(currentClaim);
    };
  }, [registry]);

  const overlay = (
    <WorkspaceHighlightOverlay
      canvas={input.canvas}
      data={input.data}
      drawn={workspaceHighlighting && availability.available}
      focus={focus}
      geometry={geometry}
      layer={labelLayer}
      onSelect={
        input.onLabel
          ? (label) => latest.current.input.onLabel?.(label)
          : undefined
      }
      selection={elements?.selection}
      sessions={sessions}
      tab={elements?.panelTab}
    />
  );
  return {
    available: availability.available,
    ...(availability.reason ? { reason: availability.reason } : {}),
    highlighting: workspaceHighlighting,
    toggle,
    stop,
    overlay,
  };
}
