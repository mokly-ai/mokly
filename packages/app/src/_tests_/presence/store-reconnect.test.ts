import assert from "node:assert/strict";
import { test } from "node:test";

import { frame, place, presenceFixture, tab } from "./fixture";

test("the bar shows a reconnect only after the first retry fails, keeps the people that it knew, and the canvas hides pointers and selections meanwhile", () => {
  const live = presenceFixture();
  live.at();
  live.open(
    tab("maya-1", "maya", {
      location: place("specs/pricing"),
      selection: { frame: frame() },
    }),
  );
  live.hear({
    type: "cursor",
    connection: "maya-1",
    cursor: { frame: frame(), x: 1, y: 2, dx: 0, dy: 0 },
  });

  live.drop();
  assert.equal(live.presence.bar().reconnecting, false);
  assert.equal(live.presence.canvas().cursors.length, 1);

  live.failOpen();
  const bar = live.presence.bar();
  const canvas = live.presence.canvas();
  assert.equal(bar.reconnecting, true);
  assert.deepEqual(
    bar.people.map(({ id }) => id),
    ["maya"],
  );
  assert.deepEqual([canvas.cursors, canvas.selections], [[], []]);
  assert.deepEqual(
    canvas.readers.map(({ screenPath }) => screenPath),
    ["specs/pricing"],
  );

  live.open(tab("maya-1", "maya"));
  assert.equal(live.presence.bar().reconnecting, false);
});

test("a socket that never opened shows no reconnect", () => {
  const live = presenceFixture();
  live.failOpen();
  live.failOpen();
  assert.equal(live.presence.bar().reconnecting, false);
});
