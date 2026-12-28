import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";

import {
  ConfigurationProvider,
  useAgentMessagesPaused,
} from "../../../data/configuration-provider";
import type { FootPlace, Spent } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import {
  agentMessage,
  agentRequests,
  agentSession,
  agentStart,
  configuration,
} from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { heldUploads } from "../../data/upload-double";

import { noContext } from "./context-fixture";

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

const tabInput = {
  projectId: "project",
  branchName: "jo/one",
  branchId: "made-branch",
  apply: () => undefined,
  onStarted: () => undefined,
  onSpent: () => undefined,
  context: noContext,
};

/** The tab of one project, on the branch that `rerender` names. */
function agentTab(t: TestContext, ...answers: Response[]) {
  const requests = agentRequests(t, ...answers);
  const facts: Spent[] = [];
  const hook = renderHook(
    (branchName: string) =>
      useAgentTab({
        ...tabInput,
        branchName,
        onSpent: (fact) => facts.push(fact),
      }),
    { initialProps: tabInput.branchName, wrapper: ConfiguredPage },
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

/** Attach one file to the place's message, which Mokly takes under its name. */
async function attach(
  tab: { current: ReturnType<typeof useAgentTab> },
  uploads: ReturnType<typeof heldUploads>,
  place: FootPlace,
  name: string,
) {
  await act(async () => tab.current.files(place).add([new File(["x"], name)]));
  await act(async () => uploads.at(-1)?.accept(name));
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

test("each send carries the composer's model and effort and its own files: a message, a session from the draft tab, a start from the default branch and an adopted branch", async (t) => {
  const created = (body: unknown) => Response.json(body, { status: 201 });
  const { result, requests } = agentTab(
    t,
    created(agentMessage(2)),
    created(agentSession({ id: "new" })),
    created(agentStart()),
    created(agentStart()),
  );
  const session: FootPlace = {
    kind: "session",
    session: agentSession({ id: "own" }),
  };
  const branchDraft: FootPlace = { kind: "branch-draft", branch: "main" };
  const adopted: FootPlace = {
    kind: "branch-draft",
    branch: "jo/topic",
    adopt: true,
  };
  const uploads = heldUploads(t);
  act(() => result.current.setModel({ model: "sonnet", effort: "max" }));
  await attach(result, uploads, session, "for-session");
  await attach(result, uploads, draft, "for-draft");
  await attach(result, uploads, branchDraft, "for-branch");
  await attach(result, uploads, adopted, "for-adopted");
  act(() => result.current.setText(session, "Make it wider"));
  await sendFrom(result, session);
  act(() => result.current.setText(draft, "Check the footer"));
  await sendFrom(result, draft);
  act(() => result.current.setText(branchDraft, "Start a branch"));
  await sendFrom(result, branchDraft);
  act(() => result.current.setText(adopted, "Work here"));
  await sendFrom(result, adopted);
  const bodies = await Promise.all(
    requests.map((request): Promise<unknown> => request.clone().json()),
  );
  assert.deepEqual(bodies, [
    {
      body: "Make it wider",
      attachments: ["for-session"],
      model: "sonnet",
      effort: "max",
    },
    {
      message: "Check the footer",
      attachments: ["for-draft"],
      model: "sonnet",
      effort: "max",
    },
    {
      startBranch: "main",
      message: "Start a branch",
      attachments: ["for-branch"],
      model: "sonnet",
      effort: "max",
    },
    {
      branch: "jo/topic",
      message: "Work here",
      attachments: ["for-adopted"],
      model: "sonnet",
      effort: "max",
    },
  ]);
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

// Catches a start that keeps its pause to itself, so the line never shows.
test("a pause that refuses a message, a session from the draft tab, a start or an adopted branch pauses the page and keeps the text", async (t) => {
  const places: FootPlace[] = [
    { kind: "session", session: agentSession({ id: "own" }) },
    draft,
    { kind: "branch-draft", branch: "main" },
    { kind: "branch-draft", branch: "jo/topic", adopt: true },
  ];
  agentRequests(
    t,
    ...places.map(() => refusal(400, "agent-messages-paused", undefined)),
  );
  for (const place of places) {
    // Messages are on when the page loads, and the read after a refusal waits.
    let reads = 0;
    const readAnswer = () =>
      reads++ === 0
        ? Promise.resolve(configuration())
        : new Promise<never>(() => undefined);
    const { result, unmount } = renderHook(
      () => ({
        tab: useAgentTab(tabInput),
        paused: useAgentMessagesPaused(),
      }),
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          createElement(ConfigurationProvider, { readAnswer, children }),
      },
    );
    act(() => result.current.tab.setText(place, "Make it wider"));
    await act(async () => {
      result.current.tab.sendFrom(place);
      await setImmediate();
    });
    assert.deepEqual(
      [result.current.paused, result.current.tab.text(place)],
      [true, "Make it wider"],
      JSON.stringify(place),
    );
    unmount();
  }
});

// Catches a rest that a send elsewhere drops, and one that it brings back
// after a refusal that the same messages meet again.
test("a send from another place leaves the rest of a session's retry as its refusal left it: kept, or gone after a refusal that no retry can pass", async (t) => {
  const answers = (reason: string) => [
    Response.json(agentMessage(2), { status: 201 }),
    refusal(400, reason, undefined),
    Response.json(agentSession({ id: "new" }), { status: 201 }),
  ];
  const { result } = agentTab(
    t,
    ...answers("agent-messages-paused"),
    ...answers("permission-denied"),
  );
  const messages = ["First", "Second", "Third"].map((body) => ({ body }));
  for (const [id, rest] of [
    ["paused", messages.slice(1)],
    ["denied", undefined],
  ] as const) {
    const own = agentSession({ id });
    await act(async () => {
      result.current.sendAgain(own, messages);
      await setImmediate();
      await setImmediate();
    });
    assert.deepEqual(result.current.rest(own), rest, id);
    act(() => result.current.setText(draft, "Check the footer"));
    await sendDraft(result);
    assert.equal(result.current.text(draft), "", "the draft went");
    assert.deepEqual(result.current.rest(own), rest, id);
  }
});
