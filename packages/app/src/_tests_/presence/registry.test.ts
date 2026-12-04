import assert from "node:assert/strict";
import { test } from "node:test";

import { createPresenceRegistry } from "../../presence/registry";

import { TestClock } from "./fixture";

/** A presence that counts its starts and stops. */
function counted() {
  return {
    starts: 0,
    stops: 0,
    start() {
      this.starts += 1;
    },
    stop() {
      this.stops += 1;
    },
  };
}

test("a project's presence stays for the next page within its grace, and stops after the grace when no page holds it", () => {
  const clock = new TestClock();
  const made: ReturnType<typeof counted>[] = [];
  const registry = createPresenceRegistry({
    make: () => {
      const presence = counted();
      made.push(presence);
      return presence;
    },
    later: clock.later,
    graceMs: 10_000,
  });

  const first = registry.acquire("project", "reader");
  const other = registry.acquire("project", "reader");
  first.release();
  first.release();
  clock.tick(20_000);
  assert.deepEqual([made.length, made[0]?.stops], [1, 0]);

  other.release();
  clock.tick(9_000);
  const next = registry.acquire("project", "reader");
  assert.equal(next.presence, first.presence);
  next.release();
  clock.tick(9_999);
  assert.equal(made[0]?.stops, 0);
  assert.equal(registry.peek("project", "reader"), first.presence);
  clock.tick(1);
  assert.deepEqual([made[0]?.starts, made[0]?.stops], [1, 1]);
  assert.equal(registry.peek("project", "reader"), undefined);

  const again = registry.acquire("project", "reader");
  assert.notEqual(again.presence, first.presence);
  assert.equal(registry.acquire("project", "another").presence, made[2]);
  assert.deepEqual(
    made.map(({ starts }) => starts),
    [1, 1, 1],
  );
});
