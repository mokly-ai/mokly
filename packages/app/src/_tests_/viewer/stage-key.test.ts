import assert from "node:assert/strict";
import { test } from "node:test";

import { stageKey } from "../../screens/viewer/stage-key";

const branch = { kind: "branch", name: "main" } as const;
const commit = "a".repeat(40);

test("the same address keeps one stage key, whichever source it shows", () => {
  assert.equal(
    stageKey("project", { ref: branch, commit }),
    stageKey("project", { ref: branch, commit }),
  );
  assert.equal(stageKey("project", {}), stageKey("project", {}));
});

test("another reference, commit, publication, build or project gets another stage key", () => {
  const key = stageKey("project", { ref: branch, commit });
  for (const other of [
    stageKey("project", { ref: { kind: "branch", name: "next" }, commit }),
    stageKey("project", { ref: { kind: "pull-request", number: 7 }, commit }),
    stageKey("project", { ref: branch }),
    stageKey("project", { ref: branch, commit: "b".repeat(40) }),
    stageKey("project", { ref: branch, commit, publicationId: "p1" }),
    stageKey("project", { ref: branch, commit, buildId: "b1" }),
    stageKey("other", { ref: branch, commit }),
  ])
    assert.notEqual(other, key);
});
