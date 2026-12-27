import assert from "node:assert/strict";
import { test } from "node:test";

import { navigationOf, newNavigation } from "../../navigation/navigation-id";
import { undone } from "../../navigation/undone";

const router = { id: "entry" };
const application = { ...router, moklyNavigation: newNavigation() };

test("what an undo makes way for runs once, after the router wrote the page that the undo reached", () => {
  assert.notEqual(navigationOf(application), undefined);
  let runs = 0;
  undone.wait(() => (runs += 1));
  undone.written(router);
  assert.equal(runs, 0, "a write before the undo landed");
  undone.landed();
  undone.written(application);
  assert.equal(runs, 0, "a write of the application");
  undone.written(router);
  undone.written(router);
  assert.equal(runs, 1);
});

test("a new entry, another traversal and a later undo each end the wait", () => {
  let runs = 0;
  for (const elsewhere of [
    () => undone.drop(),
    () => undone.landed(),
    () => undone.wait(undefined),
  ]) {
    undone.wait(() => (runs += 1));
    undone.landed();
    elsewhere();
    undone.written(router);
  }
  assert.equal(runs, 0);
});
