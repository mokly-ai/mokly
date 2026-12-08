/** Asynchronous frame operations behind workspace inspection state. */

import type { ReactNode, RefObject } from "react";

import type { FrameEvent } from "@mokly/frame";

import type { GeneratedComponentView } from "../components/views.js";

import type { ShellFrameGeometryController } from "./frame_geometry_controller.js";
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
   * Receives a press of a highlight's label, which names its instance and
   * the copy at whose box it stands.
   */
  onLabel(label: WorkspaceHighlightLabel): void;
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
  registry: ShellFrameRegistry;
  sessions: readonly ShellFrameSession[];
}

/**
 * Explain the exact reason the current visible workspace cannot inspect. A
 * shown compare mode gives no reason: Changes shows it, and Inspect, whose
 * Highlight components would say the reason, is hidden while it does.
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

/** Serialize one complete mask and geometry presentation. */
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
    input.sessions.map((session, index) => [session, ready[index]!]),
  );
  for (const session of input.registry.values()) {
    if (!selected.has(session))
      ignoreFrameOperation(() => session.mounted?.highlight([], "off"));
  }
  await Promise.all(
    input.sessions.map((session) =>
      selected
        .get(session)!
        .highlight(workspaceInspectionKeys(session), "pick"),
    ),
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

/** The instances that a frame's highlight draws: those its view owns. */
export function workspaceInspectionKeys(
  session: ShellFrameSession,
): readonly string[] {
  if (session.usage.status !== "ready") return [];
  return session.usage.instances
    .filter((instance) => instance.owner.kind === "entry")
    .map((instance) => instance.key);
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

export function focusWorkspaceHighlightControl(
  toggle: HTMLElement | null,
): void {
  queueMicrotask(() => toggle?.focus({ preventScroll: true }));
}

function ignoreFrameOperation(
  operation: () => Promise<void> | undefined,
): void {
  try {
    void operation()?.catch(() => undefined);
  } catch {
    return;
  }
}
