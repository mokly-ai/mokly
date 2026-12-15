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

/** Whether a mounted frame shows the scope of a description. */
export function matchesFrameElement(
  session: ShellFrameSession,
  reference: ElementRef,
): boolean {
  return Boolean(session.mounted && matchesFrameScope(session, reference));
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
