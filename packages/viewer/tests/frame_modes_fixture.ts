import assert from "node:assert/strict";

import { FrameError } from "@mokly/frame/internal";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";

import {
  adapter,
  reference,
  sessionFixture,
  type Deferred,
} from "./frame_inspection_fixture.js";

/** A frame that records each mode, and holds or rejects the ones of a test. */
export function frame(registry: ShellFrameRegistry, id: string, seen = false) {
  const modes: string[] = [];
  const answers: { off?: Deferred<void>; highlight?: Deferred<void> } = {};
  const session = sessionFixture(registry, id, [], undefined, (_keys, mode) => {
    modes.push(mode);
    return (
      (mode === "pick" ? undefined : answers[mode]?.promise) ??
      Promise.resolve()
    );
  });
  if (seen)
    Object.assign(session.element, {
      isConnected: true,
      getClientRects: () => [{}],
    });
  const highlight = () =>
    registry.inspection.highlightInstance(reference(session), [session]);
  return { answers, highlight, modes, session };
}

/** An outcome that never leaves its rejection without a handler. */
export const outcomeOf = (call: Promise<unknown>) =>
  call.then(
    () => "resolved",
    (error: { code?: string }) => error.code ?? String(error),
  );

export const REFUSED = () => Promise.reject(new FrameError("limit"));

/** A highlight on `first` that shows, and a `second` frame without one. */
export async function shownHighlight(seen = false) {
  const registry = new ShellFrameRegistry(adapter);
  const first = frame(registry, "first", seen);
  const second = frame(registry, "second", seen);
  await first.highlight();
  const { inspection } = registry;
  const claim = inspection.getSnapshot().active;
  assert.ok(claim);
  first.modes.length = 0;
  second.modes.length = 0;
  return { claim, first, inspection, registry, second };
}
