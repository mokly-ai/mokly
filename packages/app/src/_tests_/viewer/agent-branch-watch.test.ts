import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentBranch } from "../../api/types";
import { createLiveClient } from "../../data/live-client";
import { watchAgentBranch } from "../../viewer/agent-branch-watch";

import { agentBranch } from "./agent-fixtures";

function fixture(branch: AgentBranch) {
  const socket = Object.assign(new EventTarget(), { close: () => undefined });
  const client = createLiveClient({
    apiOrigin: "https://api.example",
    openSocket: () => socket,
    schedule: () => () => undefined,
    visible: () => true,
    onVisibilityChange: () => () => undefined,
    projectReads: { listen: () => () => undefined, sent: () => 0 },
    random: () => 0,
  });
  const reads: string[] = [];
  const stop = watchAgentBranch(
    branch.projectId,
    () => branch,
    () => reads.push(branch.id),
    () => undefined,
    client,
  );
  socket.dispatchEvent(new Event("open"));
  reads.length = 0;
  return {
    notice(kind: string, id: string) {
      const data = JSON.stringify({ type: "notice", kind, id, sequence: 0 });
      socket.dispatchEvent(new MessageEvent("message", { data }));
    },
    reads,
    stop,
  };
}

test("only a connect-link notice for the current link reads the branch again", (t) => {
  const branch = agentBranch({
    sandbox: {
      state: "running",
      step: null,
      link: { id: "current-link", online: true, serve: "ready" },
    },
  });
  const { notice, reads, stop } = fixture(branch);
  t.after(stop);

  notice("connect-link", "other-link");
  assert.deepEqual(reads, []);
  notice("connect-link", "current-link");
  assert.deepEqual(reads, [branch.id]);
});

test("any connect-link notice reads a branch that has no link", (t) => {
  const branch = agentBranch();
  const { notice, reads, stop } = fixture(branch);
  t.after(stop);

  notice("connect-link", "new-link");
  assert.deepEqual(reads, [branch.id]);
});

test("an agent-branch notice reads only the branch it names", (t) => {
  const branch = agentBranch();
  const { notice, reads, stop } = fixture(branch);
  t.after(stop);

  notice("agent-branch", "other-branch");
  assert.deepEqual(reads, []);
  notice("agent-branch", branch.id);
  assert.deepEqual(reads, [branch.id]);
});
