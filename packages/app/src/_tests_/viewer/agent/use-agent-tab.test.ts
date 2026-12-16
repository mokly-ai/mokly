import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { FootPlace, Spent } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import {
  agentMessage,
  agentRequests,
  agentSession,
  agentStart,
} from "../../data/agent-fixtures";

import { readModels } from "./model-fixture";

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
  const requests = agentRequests(t, ...answers);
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
        models: readModels,
        events: undefined,
      }),
    { initialProps: "jo/one" },
  );
  return { ...hook, facts, requests };
}

/** Send a place's text and wait for the API's answer. */
async function sendFrom(
  tab: { current: ReturnType<typeof useAgentTab> },
  place: FootPlace = draft,
) {
  await act(async () => {
    tab.current.sendFrom(place);
    await setImmediate();
  });
}

/** Send the draft's text and wait for the API's answer. */
async function sendDraft(tab: { current: ReturnType<typeof useAgentTab> }) {
  await sendFrom(tab);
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

test("each send carries its own place's model and effort: a picked one, or the default choice of a draft", async (t) => {
  const created = (body: unknown) => Response.json(body, { status: 201 });
  const { result, requests } = agentTab(
    t,
    created(agentMessage(2)),
    created(agentSession({ id: "new" })),
    created(agentStart()),
  );
  const session: FootPlace = {
    kind: "session",
    session: agentSession({ id: "own" }),
  };
  const branchDraft: FootPlace = { kind: "branch-draft", branch: "main" };
  act(() =>
    result.current.pick(
      session,
      { model: "claude-haiku-5-5", effort: "xhigh" },
      false,
    ),
  );
  act(() =>
    result.current.pick(
      branchDraft,
      { model: "gpt-6.2-sol", effort: "medium" },
      false,
    ),
  );
  act(() => result.current.setText(session, "Make it wider"));
  await sendFrom(result, session);
  act(() => result.current.setText(draft, "Check the footer"));
  await sendFrom(result, draft);
  act(() => result.current.setText(branchDraft, "Start a branch"));
  await sendFrom(result, branchDraft);
  const bodies = await Promise.all(
    requests.map((request): Promise<unknown> => request.clone().json()),
  );
  assert.deepEqual(bodies, [
    { body: "Make it wider", model: "claude-haiku-5-5", effort: "xhigh" },
    { message: "Check the footer", model: "claude-opus-5-5", effort: "high" },
    {
      startBranch: "main",
      message: "Start a branch",
      model: "gpt-6.2-sol",
      effort: "medium",
    },
  ]);
});

test("a pick of the other agent's model in a session moves its text after the draft tab's text, and the session keeps its own choice", (t) => {
  const { result } = agentTab(t);
  const session: FootPlace = {
    kind: "session",
    session: agentSession({ id: "own", agent: "claude" }),
  };
  const haiku = { model: "claude-haiku-5-5", effort: "low" } as const;
  const sol = { model: "gpt-6.2-sol", effort: "high" } as const;
  act(() => result.current.pick(session, haiku, false));
  act(() => result.current.setText(draft, "Keep the header"));
  act(() => result.current.setText(session, "Make it wider"));
  act(() => result.current.pick(session, sol, true));
  assert.deepEqual(
    {
      choice: result.current.choice,
      session: result.current.text(session),
      draft: result.current.text(draft),
      sessionChoice: result.current.choiceOf(session),
      draftChoice: result.current.choiceOf(draft),
      draftAgent: result.current.agentOf(draft),
    },
    {
      choice: { selected: "draft", draft: true },
      session: "",
      draft: "Keep the header\nMake it wider",
      sessionChoice: haiku,
      draftChoice: sol,
      draftAgent: "codex",
    },
  );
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
