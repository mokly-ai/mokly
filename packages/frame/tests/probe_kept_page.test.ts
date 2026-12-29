import assert from "node:assert/strict";
import test from "node:test";

import {
  outer,
  outerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

test("the runtime of a page that the browser keeps still works at the return", (t) => {
  const fixture = runtimeFixture(t);
  const { runtime, events, win } = fixture;
  const page = (type: string, persisted: boolean) =>
    win.dispatchEvent(Object.assign(new win.Event(type), { persisted }));
  runtime.__subscribe(["hover"]);
  // Without this highlight, a hit at 25 names the inner instance.
  runtime.__highlight([outer], "highlight");
  page("pagehide", true);
  page("pageshow", true);
  assert.deepEqual(fixture.facts(), { disconnected: 0, disposed: 0 });
  fixture.point("pointermove", 25);
  fixture.flush();
  assert.deepEqual(events, [
    { type: "hover", key: outer, boxes: [outerBox, repeatedBox] },
  ]);
  assert.equal(fixture.point("click", 25), true, "a click is held");
  page("pagehide", false);
  assert.deepEqual(fixture.facts(), { disconnected: 2, disposed: 1 });
});
