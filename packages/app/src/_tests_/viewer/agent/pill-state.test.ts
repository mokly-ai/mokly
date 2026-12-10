import assert from "node:assert/strict";
import { test } from "node:test";

import { sandboxState } from "../../../viewer/agent/pill-state";

test("the pill says Starting, Live or Paused from the sandbox and its link", () => {
  const link = (
    online: boolean,
    serve: "starting" | "ready" | null = "ready",
  ) => ({
    id: "link",
    online,
    serve,
  });
  const cases = [
    ["starting", null, "starting"],
    ["running", link(true), "live"],
    ["running", link(false), "starting"],
    ["running", link(true, "starting"), "starting"],
    ["running", null, "starting"],
    ["paused", null, "paused"],
    ["lost", null, "paused"],
  ] as const;
  for (const [state, online, said] of cases)
    assert.equal(
      sandboxState({ state, step: null, link: online }),
      said,
      state + " " + JSON.stringify(online),
    );
});
