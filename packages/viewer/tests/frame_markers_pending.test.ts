/**
 * A marker follows its own frame while the measurement of another frame's
 * marker is pending.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { MarkerState } from "../src/host/types.js";
import { ShellFrameMarkers } from "../src/shell/frame_markers.js";
import {
  ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";
import { MarkerStore } from "../src/shell/marker_store.js";

import {
  adapter,
  reference,
  sessionFixture,
} from "./frame_inspection_fixture.js";

/** Markers over the frames of `kept` and `compared`, with no page layout. */
function markersFixture() {
  const registry = new ShellFrameRegistry(adapter);
  const frame = (id: string): ShellFrameSession => ({
    ...sessionFixture(registry, id),
    element: { isConnected: true } as HTMLIFrameElement,
  });
  const kept = frame("kept");
  const compared = frame("compared");
  const sessions = [kept, compared];
  const pending = new Set<ShellFrameSession>();
  registry.refreshGeometry = () => undefined;
  registry.geometry.snapshot = (session) => ({
    cycle: 1,
    pending: pending.has(session),
    result: {
      kind: "ready",
      boundaries: [{ key: reference(session).key, ranges: [] }],
    },
  });
  const states: (readonly MarkerState[])[] = [];
  let shown: readonly ShellFrameSession[] = sessions;
  const markers = new ShellFrameMarkers(
    {} as HTMLElement,
    registry,
    () => shown,
    new MarkerStore(),
    () => ({ onMarkerChange: (next) => states.push(next) }),
    (error) => error as Error,
    () => null,
  );
  const targets = {
    list: sessions.map((session) => ({
      id: session.identity.entryPath,
      instance: reference(session),
    })),
    uniqueIds: true,
  };
  return {
    kept,
    markers,
    pending,
    show: (next: readonly ShellFrameSession[]) => (shown = next),
    states,
    targets,
  };
}

test("a pending marker keeps its state, and a marker whose frame leaves becomes unavailable", () => {
  const { kept, markers, pending, show, states, targets } = markersFixture();
  markers.update(targets);
  const measured = [
    { id: "kept", status: "hidden" },
    { id: "compared", status: "hidden" },
  ];
  assert.deepEqual(states, [measured]);

  pending.add(kept);
  show([kept]);
  markers.changed();
  assert.deepEqual(states.slice(1), [
    [measured[0], { id: "compared", status: "unavailable" }],
  ]);
});

test("the first states of new markers wait until every marker has one", () => {
  const { kept, markers, pending, show, states, targets } = markersFixture();
  pending.add(kept);
  markers.update(targets);
  show([kept]);
  markers.changed();
  assert.deepEqual(states, []);

  pending.clear();
  markers.changed();
  assert.deepEqual(states, [
    [
      { id: "kept", status: "hidden" },
      { id: "compared", status: "unavailable" },
    ],
  ]);
});
