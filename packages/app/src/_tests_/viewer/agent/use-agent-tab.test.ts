import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { Spent } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import { agentRequests } from "../../data/agent-fixtures";

/*
 * The reader's own state of the Agent tab, through the real `useWrite` and
 * the real API client, whose answers `agentRequests` gives.
 */

const draft = { kind: "draft" } as const;

const spent: Spent = {
  plan: "free",
  resetsAt: "2027-01-01T00:00:00Z",
  minutes: 300,
};

function refusal(status: number, reason: string, data: unknown): Response {
  const error = { code: "failed-precondition", reason, message: "No." };
  return Response.json(
    { error: { ...error, request_id: "ref", data } },
    { status },
  );
}

/** The tab of one project, on the branch that `rerender` names. */
function agentTab(t: TestContext, ...answers: Response[]) {
  agentRequests(t, ...answers);
  const facts: Spent[] = [];
  const hook = renderHook(
    (branchName: string) =>
      useAgentTab({
        projectId: "project",
        branchName,
        branchId: "made-branch",
        apply: () => undefined,
        onStarted: () => undefined,
        onSpent: (fact) => facts.push(fact),
      }),
    { initialProps: "jo/one" },
  );
  return { ...hook, facts };
}

/** Send the draft's text and wait for the API's answer. */
async function sendDraft(tab: { current: ReturnType<typeof useAgentTab> }) {
  await act(async () => {
    tab.current.sendFrom(draft);
    await setImmediate();
  });
}

test("a branch change starts the Agent tab clean: no open draft, no draft text and no stored refusal", async (t) => {
  const { result, rerender } = agentTab(
    t,
    refusal(429, "agent-sandbox-limit", { branches: [] }),
  );
  act(() => result.current.openDraft());
  act(() => result.current.setText(draft, "Make the hero primary"));
  await sendDraft(result);
  assert.equal(result.current.refusal?.key, "draft");
  assert.equal(result.current.text(draft), "Make the hero primary");

  rerender("jo/two");
  assert.deepEqual(result.current.choice, {
    selected: undefined,
    draft: false,
  });
  assert.equal(result.current.text(draft), "");
  assert.equal(result.current.refusal, undefined);
  assert.equal(result.current.sentKey, undefined);
});

test("a send that the spent pool refuses writes the spent fact into the project read and keeps the draft's text", async (t) => {
  const { result, facts } = agentTab(
    t,
    refusal(400, "agent-minutes-spent", spent),
  );
  act(() => result.current.setText(draft, "Make the hero primary"));
  await sendDraft(result);
  assert.deepEqual(facts, [spent]);
  assert.equal(result.current.text(draft), "Make the hero primary");
});
