import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import { draftKey } from "../../../viewer/agent/row-tabs";
import {
  agentFoot,
  agentView,
  composerLines,
  sheetHeight,
} from "../../../viewer/agent/state";
import type {
  AgentFoot,
  SendRefusal,
  TabAccess,
} from "../../../viewer/agent/state";
import { agentBranch, agentSession } from "../../data/agent-fixtures";

const reader = "reader";
const other = { id: "alex", name: "Alex" };
const spent = {
  plan: "free" as const,
  resetsAt: "2026-10-01T00:00:00Z",
  minutes: 300,
};
const login = { plan: "free" as const, creditsSpent: true, resetsAt: null };

function canStart(
  over: Partial<Extract<TabAccess, { kind: "can-start" }>> = {},
): TabAccess {
  return {
    kind: "can-start",
    owner: true,
    signInRequired: false,
    spent: null,
    ...over,
  };
}

const own = agentSession({ id: "own", createdAt: "2026-12-09T12:00:00Z" });
const theirs = agentSession({
  id: "theirs",
  starter: other,
  createdAt: "2026-12-09T13:00:00Z",
});

function follow(
  sessions = [theirs, own],
  branch = agentBranch(),
): AgentFollowState {
  return {
    branchId: branch.id,
    branch: { status: "ready", value: branch },
    sessions: { status: "ready", value: sessions },
  };
}

function view(over: Partial<Parameters<typeof agentView>[0]> = {}) {
  return agentView({
    access: canStart(),
    follow: follow(),
    start: {
      status: "ready",
      value: { shown: "feature/hero", defaultBranch: "main" },
    },
    readerId: reader,
    choice: { selected: undefined, draft: false },
    refusal: undefined,
    ...over,
  });
}

function branchView(over: Partial<Parameters<typeof agentView>[0]> = {}) {
  const shown = view(over);
  assert.equal(shown.kind, "agent-branch");
  if (shown.kind !== "agent-branch") throw new Error("an agent branch");
  return shown;
}

function limitRefusal(): Extract<SendRefusal, { kind: "limit" }> {
  const error = new ApiError({
    code: "resource-exhausted",
    reason: "agent-sandbox-limit",
    message: "limit",
    requestId: "request",
    status: 429,
  });
  return { kind: "limit", error, branches: [] };
}

test("the row lists the shown sessions oldest first, then the draft, and shows the newest by default", () => {
  const hidden = agentSession({ id: "hidden", hidden: true });
  const shown = branchView({ follow: follow([theirs, hidden, own]) });
  assert.deepEqual(
    shown.tabs.map((tab) => tab.key),
    ["own", "theirs"],
  );
  assert.equal(shown.current?.key, "theirs");

  const chosen = branchView({ choice: { selected: "own", draft: false } });
  assert.equal(chosen.current?.key, "own");

  const drafted = branchView({ choice: { selected: draftKey, draft: true } });
  assert.deepEqual(
    drafted.tabs.map((tab) => tab.key),
    ["own", "theirs", draftKey],
  );
  assert.equal(drafted.current?.key, draftKey);

  // A choice that the row no longer holds, such as a hidden tab, falls back.
  const gone = branchView({ choice: { selected: "hidden", draft: false } });
  assert.equal(gone.current?.key, "theirs");
});

test("a reader who can start gets the draft when every session is hidden, and a reviewer gets no tab", () => {
  const hidden = [agentSession({ id: "a", hidden: true })];
  const lone = branchView({ follow: follow(hidden) });
  assert.equal(lone.current?.key, draftKey);
  // A close of the lone draft would leave the row as it is, so it has no ×.
  assert.equal(lone.closable, false);
  assert.equal(branchView().closable, true);
  const reviewer = branchView({
    follow: follow(hidden),
    access: { kind: "read-only" },
  });
  assert.deepEqual(reviewer.tabs, []);
  assert.deepEqual(reviewer.foot, { kind: "none" });
});

test("the body follows the access rule, then the branch read", () => {
  assert.deepEqual(view({ access: { kind: "team-required", owner: false } }), {
    kind: "team-card",
    owner: false,
  });
  assert.deepEqual(view({ access: { kind: "loading" } }), { kind: "wait" });
  assert.deepEqual(view({ follow: undefined }), { kind: "wait" });
  const none: AgentFollowState = {
    branch: { status: "ready", value: null },
    sessions: { status: "ready", value: [] },
  };
  assert.deepEqual(view({ follow: none, access: { kind: "read-only" } }), {
    kind: "no-sessions",
  });
  // A shown branch other than the default branch is adopted, with no line.
  assert.deepEqual(view({ follow: none }), {
    kind: "branch-draft",
    start: "feature/hero",
    adopt: true,
    foot: { kind: "composer", startsFrom: undefined, limit: undefined },
  });
  // The default branch starts a new branch, with its line.
  const main = { shown: "main", defaultBranch: "main" };
  assert.deepEqual(
    view({ follow: none, start: { status: "ready", value: main } }),
    {
      kind: "branch-draft",
      start: "main",
      adopt: false,
      foot: { kind: "composer", startsFrom: "main", limit: undefined },
    },
  );
  // A shown branch that the start branches route does not list, such as an
  // agent branch that is not on GitHub, starts from the default branch.
  const unlisted = { shown: undefined, defaultBranch: "main" };
  assert.deepEqual(
    view({ follow: none, start: { status: "ready", value: unlisted } }),
    {
      kind: "branch-draft",
      start: "main",
      adopt: false,
      foot: { kind: "composer", startsFrom: "main", limit: undefined },
    },
  );
  // The draft waits for the start branch.
  assert.deepEqual(view({ follow: none, start: { status: "loading" } }), {
    kind: "wait",
  });
  const reading: AgentFollowState = {
    ...follow(),
    sessions: { status: "loading" },
  };
  assert.deepEqual(view({ follow: reading }), { kind: "wait" });
});

test("which notice stands under the log of each place", () => {
  const foot = (
    access: TabAccess,
    place: Parameters<typeof agentFoot>[0]["place"],
    refusal?: SendRefusal,
  ) => agentFoot({ access, readerId: reader, place, refusal });
  const session = { kind: "session" as const, session: own };
  const another = { kind: "session" as const, session: theirs };
  const cases: [string, AgentFoot, AgentFoot][] = [
    [
      "a reviewer reads who runs the session",
      foot({ kind: "read-only" }, session),
      { kind: "runs", starter: "Jo", signIn: false },
    ],
    [
      "a reviewer's draft has nothing",
      foot({ kind: "read-only" }, { kind: "draft" }),
      { kind: "none" },
    ],
    [
      "another member's session",
      foot(canStart(), another),
      { kind: "runs", starter: "Alex", signIn: false },
    ],
    [
      "the sign-in notice stands over another member's line",
      foot(canStart({ signInRequired: true }), another),
      { kind: "runs", starter: "Alex", signIn: true },
    ],
    [
      "the sign-in notice takes the composer's place",
      foot(canStart({ signInRequired: true }), session),
      { kind: "sign-in" },
    ],
    [
      "the sign-in notice takes a draft's place",
      foot(canStart({ signInRequired: true }), {
        kind: "branch-draft",
        branch: "main",
      }),
      { kind: "sign-in" },
    ],
    [
      "the spent notice comes before the sign-in notice",
      foot(canStart({ signInRequired: true, spent }), session),
      { kind: "spent", spent, owner: true },
    ],
    [
      "a stored spent refusal yields to a project read that finds time again",
      foot(canStart(), { kind: "draft" }, { kind: "spent", spent }),
      { kind: "composer", startsFrom: undefined, limit: undefined },
    ],
    [
      "no login takes the composer's place, with the refusal's facts and the owner",
      foot(canStart(), session, { kind: "no-login", data: login }),
      { kind: "no-login", data: login, owner: true },
    ],
    [
      "the own composer",
      foot(canStart(), session),
      { kind: "composer", startsFrom: undefined, limit: undefined },
    ],
  ];
  for (const [name, actual, expected] of cases)
    assert.deepEqual(actual, expected, name);
  const limited = foot(canStart(), session, limitRefusal());
  assert.equal(limited.kind === "composer" && limited.limit?.kind, "limit");
});

test("a send's refusal stands only in the place that sent it", () => {
  const refusal = {
    key: "own",
    refusal: { kind: "no-login" as const, data: login },
  };
  const onOwn = branchView({
    choice: { selected: "own", draft: false },
    refusal,
  });
  assert.deepEqual(onOwn.foot, { kind: "no-login", data: login, owner: true });
  const theirsShown = branchView({
    follow: follow([agentSession({ id: "second" }), own]),
    refusal,
  });
  assert.deepEqual(theirsShown.foot, {
    kind: "composer",
    startsFrom: undefined,
    limit: undefined,
  });
});

test("the lines over the composer stand in their order, the credit line nearest the composer", () => {
  assert.deepEqual(composerLines({ skipped: "skipped", credit: "credit" }), [
    "skipped",
    "credit",
  ]);
  assert.deepEqual(composerLines({ skipped: undefined, credit: "credit" }), [
    "credit",
  ]);
  assert.deepEqual(
    composerLines<string>({ skipped: undefined, credit: undefined }),
    [],
  );
});

test("the phone sheet expands only where a notice or a refusal replaces or surrounds the reader's composer", () => {
  const composer: AgentFoot = {
    kind: "composer",
    startsFrom: undefined,
    limit: undefined,
  };
  const cases: [AgentFoot, "compact" | "expanded"][] = [
    [{ kind: "sign-in" }, "expanded"],
    [{ kind: "spent", spent, owner: false }, "expanded"],
    [{ kind: "no-login", data: login, owner: false }, "expanded"],
    [{ ...composer, limit: limitRefusal() }, "expanded"],
    [composer, "compact"],
    [{ kind: "runs", starter: "Alex", signIn: true }, "compact"],
    [{ kind: "runs", starter: "Alex", signIn: false }, "compact"],
    [{ kind: "none" }, "compact"],
  ];
  for (const [foot, height] of cases)
    assert.equal(sheetHeight(foot), height, JSON.stringify(foot.kind));
});
