import assert from "node:assert/strict";
import { test } from "node:test";

import { watchSpentRecheck } from "../../../viewer/agent/spent-recheck";
import { agentSchedule } from "../../data/agent-fixtures";

test("a shown spent notice reads the project on focus, when the tab shows again and once a minute, only in a visible tab", (t) => {
  const clock = agentSchedule();
  const window = new EventTarget();
  let reads = 0;
  const stop = watchSpentRecheck(() => (reads += 1), {
    ...clock.schedule,
    onFocus(change) {
      window.addEventListener("focus", change);
      return () => window.removeEventListener("focus", change);
    },
  });
  t.after(stop);

  assert.equal(reads, 0);
  assert.deepEqual(clock.intervals(), [60_000]);
  clock.tick(60_000);
  assert.equal(reads, 1);
  window.dispatchEvent(new Event("focus"));
  assert.equal(reads, 2);

  clock.show(false);
  clock.tick(60_000);
  window.dispatchEvent(new Event("focus"));
  assert.equal(reads, 2);
  clock.show(true);
  assert.equal(reads, 3);

  stop();
  clock.tick(60_000);
  window.dispatchEvent(new Event("focus"));
  clock.show(true);
  assert.equal(reads, 3);
  assert.deepEqual(clock.intervals(), []);
});
