/**
 * A marker follows its own frame while the measurement of another frame's
 * marker is pending.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { MarkerState } from "../src/host/types.js";
import type { FrameAway } from "../src/shell/frame_layout_context.js";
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
  const failed = new Set<ShellFrameSession>();
  const host = { onFailure: () => {} };
  registry.refreshGeometry = () => undefined;
  registry.geometry.snapshot = (session) => ({
    cycle: 1,
    pending: pending.has(session),
    result: failed.has(session)
      ? { kind: "error", error: new Error("Measurement failed") }
      : {
          kind: "ready",
          boundaries: [{ key: reference(session).key, ranges: [] }],
        },
  });
  const states: (readonly MarkerState[])[] = [];
  const store = new MarkerStore();
  let shown: readonly ShellFrameSession[] = sessions;
  const markers = new ShellFrameMarkers(
    {} as HTMLElement,
    registry,
    () => shown,
    store,
    () => ({ onMarkerChange: (next) => states.push(next) }),
    (error) => {
      host.onFailure();
      return error as Error;
    },
    () => null,
    () => "other-view",
  );
  const targets = {
    list: sessions.map((session) => ({
      id: session.identity.entryPath,
      instance: reference(session),
    })),
    uniqueIds: true,
  };
  return {
    /** Name why the frame of `compared` does not show. */
    away: (cause: FrameAway) => {
      for (const session of registry.values())
        if (session.identity.entryPath === "compared")
          session.layout = { stage: undefined, ...session.layout, away: cause };
    },
    compared,
    failed,
    host,
    kept,
    markers,
    pending,
    show: (next: readonly ShellFrameSession[]) => (shown = next),
    states,
    store,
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
    [measured[0], { id: "compared", status: "unavailable", cause: "unknown" }],
  ]);
});

test("a pending marker keeps the latest cause of its state, also when only the cause changed", () => {
  const { away, compared, markers, pending, show, states, targets, kept } =
    markersFixture();
  markers.update(targets);
  show([kept]);
  markers.changed();
  away("other-view");
  markers.changed();
  const latest = [
    { id: "kept", status: "hidden" },
    { id: "compared", status: "unavailable", cause: "other-view" },
  ];
  assert.deepEqual(states.at(-1), latest);

  const reported = states.length;
  pending.add(compared);
  show([kept, compared]);
  markers.changed();
  assert.deepEqual(states.slice(reported), []);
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
      { id: "compared", status: "unavailable", cause: "unknown" },
    ],
  ]);
});

test("a marker whose target changed has no placement until its new target is measured, and holds no other marker", () => {
  const { kept, compared, markers, pending, show, states, store, targets } =
    markersFixture();
  markers.update(targets);
  const placed = () =>
    store.getSnapshot().map(({ id, status }) => `${id} ${status}`);
  assert.deepEqual(placed(), ["kept hidden", "compared hidden"]);

  // The host keeps the id of the second marker and gives it the first target.
  const list = [
    targets.list[0]!,
    { id: "compared", instance: reference(kept) },
    { id: "added", instance: reference(compared) },
  ];
  pending.add(kept);
  markers.update({ list, uniqueIds: true });
  assert.deepEqual(placed(), ["kept hidden", "added hidden"]);
  show([kept]);
  markers.changed();
  assert.deepEqual(placed(), ["kept hidden", "added unavailable"]);
  // The states of the new list still wait for every marker.
  assert.equal(states.length, 1);

  pending.clear();
  markers.changed();
  assert.deepEqual(placed(), [
    "kept hidden",
    "compared hidden",
    "added unavailable",
  ]);
  assert.equal(states.length, 2);
});

test("a host that changes or removes the markers from an error callback gets no state of the old ones", () => {
  for (const change of ["remove", "replace"] as const) {
    const { compared, failed, host, kept, markers, pending, states, targets } =
      markersFixture();
    markers.update(targets);
    states.length = 0;
    pending.add(kept);
    failed.add(compared);
    host.onFailure = () => {
      host.onFailure = () => {};
      if (change === "remove") markers.dispose();
      else markers.update({ list: [], uniqueIds: true });
    };
    markers.changed();
    assert.deepEqual(states, change === "remove" ? [] : [[]], change);
  }
});
