import assert from "node:assert/strict";
import test from "node:test";

import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

test("the runtime of a page that the browser keeps still works at the return", (t) => {
  const fixture = runtimeFixture(t);
  const { runtime, events, win } = fixture;
  const page = (type: string, persisted: boolean) =>
    win.dispatchEvent(Object.assign(new win.Event(type), { persisted }));
  runtime.__subscribe(["hover"]);
  runtime.__highlight([inner], "highlight");
  page("pagehide", true);
  page("pageshow", true);
  assert.deepEqual(fixture.facts(), { disconnected: 0, disposed: 0 });
  fixture.point("pointermove", 25);
  fixture.flush();
  assert.deepEqual(events, [
    { type: "hover", key: inner, boxes: [innerBox, repeatedBox] },
  ]);
  page("pagehide", false);
  assert.deepEqual(fixture.facts(), { disconnected: 2, disposed: 1 });
});
