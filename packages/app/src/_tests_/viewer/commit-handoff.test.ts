import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { useCommitHandoff } from "../../screens/viewer/commit-handoff";
import type { ViewerEntry } from "../../viewer/entry";

import { agentBranch } from "./agent-fixtures";
import { publication } from "./fixtures";

const shown: ViewerEntry = {
  kind: "publication",
  publication: publication({ branch: "topic", headSha: "1".repeat(40) }),
};

// View latest at a project address can open the default branch, whose agent
// runs, so its stage shows live screens, which have no commit.
test("View latest is over once the live screens of an agent branch install, and a later screen restores nothing", () => {
  const restored: string[] = [];
  const { result } = renderHook(() => useCommitHandoff("project"));
  act(() =>
    result.current.begin(shown, "2".repeat(40), shown, () => {
      restored.push("topic");
    }),
  );
  assert.equal(result.current.pending, true);

  const live: ViewerEntry = {
    kind: "agent-branch",
    branch: agentBranch({ name: "main" }),
    stage: { kind: "live" },
  };
  act(() => result.current.installed(live));
  assert.equal(result.current.pending, false);
  assert.equal(result.current.cancel(), false);
  assert.deepEqual(restored, []);
});
