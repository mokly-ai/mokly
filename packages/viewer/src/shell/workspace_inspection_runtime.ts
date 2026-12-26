/** Asynchronous frame operations behind workspace inspection state. */

import type { ReactNode, RefObject } from "react";

import type { FrameEvent } from "@mokly/frame";

import type { GeneratedComponentView } from "../components/views.js";

import type { ShellFrameGeometryController } from "./frame_geometry_controller.js";
import { ignoreFrameOperation } from "./frame_highlight_modes.js";
import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import {
  captureFrame,
  currentFrameCapture,
  validFrameUsage,
  type ShellFrameCapture,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import {
  highlightKeys,
  type HighlightCanvas,
  type HighlightFocus,
} from "./highlight_focus.js";
import type { WorkspaceData } from "./workspace_data.js";
import type { WorkspaceHighlightLabel } from "./workspace_inspection_labels.js";

export const WAITING_REASON = "Waiting for the component preview.";

export interface WorkspaceInspectionContext {
  comparisonActive: boolean;
  data: WorkspaceData;
  invalidSelection: boolean;
  views: readonly GeneratedComponentView[];
}

export interface WorkspaceInspectionInput extends WorkspaceInspectionContext {
  workspaceRef: RefObject<HTMLElement | null>;
  highlightRef: RefObject<HTMLElement | null>;
  /**
   * Whether the right panel shows the Browse tab, where the Escape that ends
   * the highlight returns focus to the switch.
   */
  browse: boolean;
  /**
   * The canvas selection of the shown tab. In Inspect it focuses its frame's
   * highlight, the label of its copy gives way to its name tag, and every
   * label that its name tag covers gives way.
   */
  canvas: HighlightCanvas;
  /**
   * Receives a press of a highlight's label, which names its instance and
   * the copy at whose box it stands. Without it, as in an entry without
   * Inspect, each label only draws.
   */
  onLabel?: ((label: WorkspaceHighlightLabel) => void) | undefined;
  /** The owner of the entry's state: another one ends the highlight. */
  owner: string;
}

export interface WorkspaceInspectionResult {
  available: boolean;
  reason?: string;
  highlighting: boolean;
  toggle(): void;
  stop(): void;
  overlay: ReactNode;
}

export interface InspectionAvailability {
  available: boolean;
  reason?: string;
}

interface PresentationInput {
  /** The claim of the presentation, which owns its frames' mode. */
  claim: ShellInspectionClaim;
  /** The nested depth of one frame's highlight, if the selection focuses one. */
  focus?: HighlightFocus | undefined;
  registry: ShellFrameRegistry;
  sessions: readonly ShellFrameSession[];
}

/**
 * Explain the exact reason the current visible workspace cannot inspect. A
 * compare mode other than Current gives no reason: it shows only in Changes,
 * and the Frames filter, whose switch would say the reason, hides meanwhile.
 */
export function inspectionAvailability(
  input: WorkspaceInspectionContext,
  sessions: readonly ShellFrameSession[],
): InspectionAvailability {
  if (input.comparisonActive) return { available: false };
  if (input.invalidSelection || input.data.removed)
    return { available: false, reason: "This preview is unavailable." };
  if (!input.views.length)
    return {
      available: false,
      reason: "Component inspection is unavailable for this view.",
    };
  if (sessions.some((session) => session.status === "error"))
    return { available: false, reason: "This preview could not be loaded." };
  if (
    sessions.length !== input.views.length ||
    sessions.some(
      (session) =>
        session.status === "loading" ||
        !session.mounted ||
        session.usage.status === "pending",
    )
  )
    return { available: false, reason: WAITING_REASON };
  if (
    input.views.some((view) => !view.usage) ||
    sessions.some((session) => !validFrameUsage(session))
  )
    return {
      available: false,
      reason: input.data.viewUsagePending
        ? WAITING_REASON
        : "Component inspection is unavailable for this view.",
    };
  if (
    !sessions.some(
      (session) =>
        session.usage.status === "ready" && session.usage.instances.length,
    )
  )
    return {
      available: false,
      reason: "No registered components are used in this view.",
    };
  return { available: true };
}

/**
 * An unavailable inspection ends the highlight, unless the preview is still
 * loading. A shown compare mode ends it too, although it gives no reason.
 */
export function endsHighlight(availability: InspectionAvailability): boolean {
  return !availability.available && availability.reason !== WAITING_REASON;
}

/**
 * Serialize one complete mask and geometry presentation. Its frames take
 * mode `pick`, and mode `off` while the Browse tab shows, through the
 * registry's highlight modes. Each frame highlights the instances of its
 * depth: the focus's on the focused frame, else the outermost.
 */
export async function presentWorkspaceInspection(
  input: PresentationInput,
  current: () => boolean,
  geometry: ShellFrameGeometryController | undefined,
): Promise<void> {
  const captures = input.sessions.map(captureFrame);
  const ready = await Promise.all(captures.map(({ session }) => session.ready));
  const stopping = input.registry.elements.waitForPickStop();
  if (stopping) await stopping;
  checkPresentation(input.registry, captures, current);
  if (
    captures.some(
      ({ session }) => session.status !== "ready" || !validFrameUsage(session),
    )
  )
    throw new Error("Frame inspection is unavailable.");
  const selected = new Map(
    input.sessions.map((session, index) => [
      session,
      { keys: highlightKeys(session, input.focus), mounted: ready[index]! },
    ]),
  );
  for (const session of input.registry.values()) {
    if (!selected.has(session))
      ignoreFrameOperation(() => session.mounted?.highlight([], "off"));
  }
  await input.registry.inspection.highlightModes.present(
    input.claim,
    selected,
    "pick",
  );
  checkPresentation(input.registry, captures, current);
  if (geometry) await geometry.refresh(input.sessions);
  checkPresentation(input.registry, captures, current);
}

function checkPresentation(
  registry: ShellFrameRegistry,
  captures: readonly ShellFrameCapture[],
  current: () => boolean,
): void {
  if (
    !current() ||
    captures.some((capture) => !currentFrameCapture(registry, capture))
  )
    throw new Error("Inspection superseded.");
}

/**
 * End the highlight when a frame's pick ends or fails. A click on an
 * instance selects it on the canvas, which the canvas selection hears.
 */
export function receiveWorkspaceFrameEvent(
  event: FrameEvent,
  highlighting: boolean,
  stop: () => void,
): void {
  if (highlighting && (event.type === "pick-end" || event.type === "error"))
    stop();
}

/** Move focus to an element once the work of the current task is done. */
export function focusAfterHighlight(target: HTMLElement): void {
  queueMicrotask(() => target.focus({ preventScroll: true }));
}
