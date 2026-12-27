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

test("View latest to another branch at the shown commit is over once the screens of that branch install", () => {
  const { result } = renderHook(() => useCommitHandoff("project"));
  const commit = "1".repeat(40);
  const on = (branch: string): ViewerEntry => ({
    kind: "publication",
    publication: publication({ id: branch, branch, headSha: commit }),
    reference: { kind: "branch", name: branch },
  });
  const topic = on("topic");
  act(() => result.current.begin(topic, commit, topic, () => undefined, true));
  act(() => result.current.installed(topic));
  act(() => result.current.unchanged(on("main")));
  assert.equal(result.current.pending, true);
  act(() => result.current.installed(on("main")));
  assert.equal(result.current.pending, false);
});

test("an agent branch that refreshes its stage does not end the press on another branch", () => {
  const restored: string[] = [];
  const { result } = renderHook(() => useCommitHandoff("project"));
  const live = (): ViewerEntry => ({
    kind: "agent-branch",
    branch: agentBranch({ name: "topic" }),
    stage: { kind: "live" },
  });
  const pressed = live();
  act(() =>
    result.current.begin(
      pressed,
      "2".repeat(40),
      pressed,
      () => void restored.push("topic"),
      true,
    ),
  );
  act(() => result.current.unchanged(live()));
  assert.equal(result.current.pending, true);
  act(() => void result.current.cancel());
  assert.deepEqual(restored, ["topic"]);
});
