import assert from "node:assert/strict";
import test from "node:test";

import { readLocalBridge } from "../../local/bridge";
import { tabAt, withWindow } from "../page-window";

test("a browser without the bridge cannot use local mode", () => {
  withWindow({ location: tabAt() }, () => {
    assert.deepEqual(readLocalBridge(), { status: "unavailable" });
  });
  assert.deepEqual(readLocalBridge(), { status: "unavailable" });
});
