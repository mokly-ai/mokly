import { FrameError } from "@mokly/frame/internal";
import type { ElementMapV1 } from "@mokly/model";

import type { ElementRef } from "../host/types.js";

import type { FrameElementState } from "./frame_element_session.js";
import {
  captureFrame,
  currentFrameCapture,
  matchesFrameScope,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { ObsoleteInspection } from "./inspection_work.js";

export function matchesFrameElement(
  session: ShellFrameSession,
  reference: ElementRef,
): boolean {
  const identity = session.elementMapIdentity;
  return Boolean(
    session.mounted &&
    matchesFrameScope(session, reference) &&
    identity?.kind === "document" &&
    identity.documentKey === reference.documentKey,
  );
}

export function frameElementRef(
  session: ShellFrameSession,
  state: FrameElementState | undefined,
  element: number | undefined,
): ElementRef | null {
  const identity = session.elementMapIdentity;
  const { entryPath, viewport, colorScheme, stepIndex } = session.identity;
  if (
    element === undefined ||
    state?.kind !== "ready" ||
    !state.map.rows[element] ||
    identity?.kind !== "document" ||
    !viewport ||
    !colorScheme
  )
    return null;
  return {
    screenPath: entryPath,
    viewport,
    colorScheme,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    documentKey: identity.documentKey,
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
  throw new FrameError(
    state.kind === "unavailable" && state.reason === "check"
      ? "invalid-boundary"
      : "unavailable",
  );
}

export function requireElementNumbers(
  map: ElementMapV1,
  elements: readonly number[],
): void {
  if (elements.some((number) => !map.rows[number]))
    throw new FrameError("missing-instance");
}

/** An element's name: its tag, and its first class after a dot. */
export function elementName(map: ElementMapV1, number: number): string {
  const [firstClass] = elementClasses(map, number);
  const tag = elementTag(map, number);
  return firstClass ? `${tag}.${firstClass}` : tag;
}

/** The tag of an element of the map, such as `button`. */
export function elementTag(map: ElementMapV1, number: number): string {
  return map.strings[map.rows[number]![0]]!;
}

/** The authored `id` of an element of the map, if it has one. */
export function elementId(
  map: ElementMapV1,
  number: number,
): string | undefined {
  const id = map.rows[number]![4];
  return id === null ? undefined : map.strings[id];
}

/** The classes of an element's authored `class`, in their order. */
export function elementClasses(
  map: ElementMapV1,
  number: number,
): readonly string[] {
  const className = map.rows[number]![5];
  if (className === null) return [];
  return map.strings[className]?.match(/[^\t\n\f\r ]+/g) ?? [];
}

/**
 * The element's own line: the path and the line of its start tag, which the
 * map records only for an element that an HTML file authored.
 */
export function elementLine(
  map: ElementMapV1,
  number: number,
): { path: string; line: number } | undefined {
  const source = map.rows[number]![6];
  if (source === null) return undefined;
  const path = map.strings[source[0]];
  return path === undefined ? undefined : { path, line: source[1] };
}
