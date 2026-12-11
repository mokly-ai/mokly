import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import type { FrameElementState } from "./frame_element_session.js";
import {
  captureFrame,
  currentFrameCapture,
  matchesFrameScope,
} from "./frame_instances.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { ObsoleteInspection } from "./inspection_work.js";

export function matchesFrameElement(
  session: ShellFrameSession,
  reference: ElementRef,
): boolean {
  return Boolean(
    session.mounted &&
    matchesFrameScope(session, reference) &&
    session.documentKey !== undefined &&
    session.documentKey === reference.documentKey,
  );
}

/**
 * The reference of an element of a frame's listed layers, by its session id,
 * or null for a frame without the element or without a saved view's
 * document key.
 */
export function frameElementRef(
  session: ShellFrameSession,
  state: FrameElementState | undefined,
  element: number | undefined,
): ElementRef | null {
  const { documentKey } = session;
  const { entryPath, viewport, colorScheme, stepIndex } = session.identity;
  if (
    element === undefined ||
    state?.kind !== "ready" ||
    !state.layers.positions.has(element) ||
    documentKey === undefined ||
    !viewport ||
    !colorScheme
  )
    return null;
  return {
    screenPath: entryPath,
    viewport,
    colorScheme,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    documentKey,
    // The session id names the element in this frame's document only.
    element,
  };
}

export function exactElementFrame(
  sessions: readonly ShellFrameSession[],
  reference: ElementRef,
): ShellFrameSession {
  const session = sessions.find((candidate) =>
    matchesFrameElement(candidate, reference),
  );
  if (!session) throw new FrameError("missing-instance");
  return session;
}

/** The listed layers of a frame, which an element interaction lists first. */
export async function prepareFrameElements(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  current: () => boolean,
): Promise<Extract<FrameElementState, { kind: "ready" }>> {
  const capture = captureFrame(session);
  await registry.elements.prepare(session);
  if (!current() || !currentFrameCapture(registry, capture))
    throw new ObsoleteInspection();
  const state = registry.elements.getState(session);
  if (state.kind === "ready") return state;
  throw new FrameError("unavailable");
}

/** Reject session ids that the listed layers do not hold. */
export function requireElements(
  layers: FrameLayers,
  elements: readonly number[],
): void {
  if (elements.some((element) => !layers.positions.has(element)))
    throw new FrameError("missing-instance");
}
