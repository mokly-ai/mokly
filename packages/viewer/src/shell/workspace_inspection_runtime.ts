/** Asynchronous frame operations behind workspace inspection state. */

import type { ReactNode, RefObject } from "react";

import type { FrameEvent } from "@mokly/frame";

import type { DetailDelivery } from "./data_requests.js";
import type { ShellFrameGeometryController } from "./frame_geometry_controller.js";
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
import type { InspectedEntry, InspectedView } from "./workspace_data.js";
import type { WorkspaceHighlightLabel } from "./workspace_inspection_labels.js";

export const WAITING_REASON = "Waiting for the component preview.";
const FAILED_REASON = "This preview could not be loaded.";

export interface WorkspaceInspectionContext {
  comparisonActive: boolean;
  data: InspectedEntry;
  /** The delivery of the route's details; absent when the route has none. */
  delivery: DetailDelivery | undefined;
  invalidSelection: boolean;
  views: readonly InspectedView[];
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
  /** The preview has not arrived yet, which keeps a highlight that is on. */
  undelivered?: true;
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
 * Explain a preview that has not arrived. Only a view that lacks its details
 * names their state: after a failed refresh, a held view still loads its frame.
 */
function undelivered({
  data,
  delivery,
}: WorkspaceInspectionContext): InspectionAvailability {
  return {
    available: false,
    reason: undeliveredReason(
      data.viewUsagePending ? delivery?.status : undefined,
    ),
    undelivered: true,
  };
}

function undeliveredReason(
  status: DetailDelivery["status"] | undefined,
): string {
  switch (status) {
    case "failed":
      return FAILED_REASON;
    case "checking":
    case "loading":
    case "ready":
    case "replaced":
    case undefined:
      return WAITING_REASON;
  }
}

/** Explain the exact reason the current visible workspace cannot inspect. */
export function inspectionAvailability(
  input: WorkspaceInspectionContext,
  sessions: readonly ShellFrameSession[],
): InspectionAvailability {
  if (input.comparisonActive)
    return {
      available: false,
      reason: "Choose Current to highlight components.",
    };
  if (input.invalidSelection || input.data.removed)
    return { available: false, reason: "This preview is unavailable." };
  if (!input.views.length)
    return {
      available: false,
      reason: "Component inspection is unavailable for this view.",
    };
  if (sessions.some((session) => session.status === "error"))
    return { available: false, reason: FAILED_REASON };
  if (
    sessions.length !== input.views.length ||
    sessions.some(
      (session) =>
        session.status === "loading" ||
        !session.mounted ||
        session.usage.status === "pending",
    )
  )
    return undelivered(input);
  if (
    input.views.some((view) => !view.usage) ||
    sessions.some((session) => !validFrameUsage(session))
  )
    return input.data.viewUsagePending
      ? undelivered(input)
      : {
          available: false,
          reason: "Component inspection is unavailable for this view.",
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
 * An unavailable inspection, also in a shown compare mode, ends the
 * highlight, unless the preview has not arrived yet.
 */
export function endsHighlight(availability: InspectionAvailability): boolean {
  return !availability.available && !availability.undelivered;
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
  await Promise.all(captures.map(({ session }) => session.ready));
  const { inspection } = input.registry;
  const check = () => checkPresentation(input.registry, captures, current);
  check();
  if (
    captures.some(
      ({ session }) => session.status !== "ready" || !validFrameUsage(session),
    )
  )
    throw new Error("Frame inspection is unavailable.");
  const frames = new Map(
    input.sessions.map((session) => [
      session,
      highlightKeys(session, input.focus),
    ]),
  );
  await inspection.highlightModes.present(input.claim, frames, "pick", check);
  // The highlight before this one stays until this one can draw.
  if (geometry) await geometry.refresh(input.sessions);
  checkPresentation(input.registry, captures, current);
  inspection.settle(input.claim);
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
