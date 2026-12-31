import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import type { FrameElementState } from "./frame_element_session.js";
import type { ShellInspectionEnd } from "./frame_inspection_types.js";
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

/**
 * How an element interaction reads the layers of a frame. `prepare` is a
 * moment of the layer reads, which lists again after a failed list. `latest`
 * is a read after a wait for the next list, which rejects a failed list with
 * `unavailable`.
 */
export type FrameElementRead = "prepare" | "latest";

/** The listed layers of a frame, which an element interaction lists first. */
export async function prepareFrameElements(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  current: () => boolean,
  read: FrameElementRead = "prepare",
): Promise<Extract<FrameElementState, { kind: "ready" }>> {
  const capture = captureFrame(session);
  await registry.elements[read](session);
  if (!current() || !currentFrameCapture(registry, capture))
    throw new ObsoleteInspection();
  const state = registry.elements.getState(session);
  if (state.kind === "ready") return state;
  throw new FrameError("unavailable");
}

/**
 * The cause of an inspection that ends because frames of it have no element
 * details any more, or nothing while each frame has them or lists its layers.
 */
export function lostElements(
  registry: ShellFrameRegistry,
  sessions: readonly ShellFrameSession[],
): ShellInspectionEnd | undefined {
  const lost = sessions.filter((session) => {
    const { kind } = registry.elements.getState(session);
    return kind === "unavailable" || kind === "unsupported";
  });
  return lost.length ? { kind: "lost", lost } : undefined;
}

/** Reject session ids that the listed layers do not hold. */
export function requireElements(
  layers: FrameLayers,
  elements: readonly number[],
): void {
  if (elements.some((element) => !layers.positions.has(element)))
    throw new FrameError("missing-instance");
}
