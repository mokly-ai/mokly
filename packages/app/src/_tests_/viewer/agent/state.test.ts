import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import { draftKey } from "../../../viewer/agent/row-tabs";
import { agentFoot, agentView, sheetHeight } from "../../../viewer/agent/state";
import type {
  AgentFoot,
  SendRefusal,
  TabAccess,
  TabBranch,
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

/** The shown branch, which Claude can work on unless a case says. */
function onBranch(
  over: Partial<Extract<TabBranch, { kind: "branch" }>> = {},
): TabBranch {
  return {
    kind: "branch",
    name: "feature/hero",
    isDefault: false,
    listed: { status: "ready", value: true },
    ...over,
  };
}

function view(over: Partial<Parameters<typeof agentView>[0]> = {}) {
  return agentView({
    access: canStart(),
    follow: follow(),
    shown: onBranch(),
    readerId: reader,
    choice: { selected: undefined, draft: false },
    refusals: {},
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
  // A branch that Claude can work on is a draft on that branch.
  assert.deepEqual(view({ follow: none }), {
    kind: "branch-draft",
    branch: "feature/hero",
    foot: { kind: "composer", limit: undefined },
  });
  // The default branch, a branch that Claude cannot work on, such as one that
  // GitHub deleted, and a stage of no branch, such as the pull request of a
  // fork, give a new thread, and a reviewer has no sessions there.
  const outside: [TabBranch, AgentFollowState | undefined][] = [
    [onBranch({ name: "main", isDefault: true }), none],
    [onBranch({ listed: { status: "ready", value: false } }), none],
    [{ kind: "none" }, undefined],
  ];
  for (const [shown, follow] of outside) {
    assert.deepEqual(view({ follow, shown }), { kind: "new-thread" });
    assert.deepEqual(view({ follow, shown, access: { kind: "read-only" } }), {
      kind: "no-sessions",
    });
  }
  // The draft waits for the read of whether Claude can work on the branch.
  const loading = onBranch({ listed: { status: "loading" } });
  assert.deepEqual(view({ follow: none, shown: loading }), { kind: "wait" });
  const { error } = limitRefusal();
  assert.deepEqual(
    view({
      follow: none,
      shown: onBranch({ listed: { status: "error", error } }),
    }),
    { kind: "error", error, read: "listed" },
  );
  assert.deepEqual(view({ shown: { kind: "reading" } }), { kind: "wait" });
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
      { kind: "composer", limit: undefined },
    ],
    [
      "no login takes the composer's place, with the refusal's facts and the owner",
      foot(canStart(), session, { kind: "no-login", data: login }),
      { kind: "no-login", data: login, owner: true },
    ],
    [
      "the own composer",
      foot(canStart(), session),
      { kind: "composer", limit: undefined },
    ],
  ];
  for (const [name, actual, expected] of cases)
    assert.deepEqual(actual, expected, name);
  const limited = foot(canStart(), session, limitRefusal());
  assert.equal(limited.kind === "composer" && limited.limit?.kind, "limit");
});

test("a send's refusal stands only in the place that sent it", () => {
  const refusals = {
    own: new ApiError({
      code: "failed-precondition",
      reason: "agent-login-required",
      message: "No login can run this message.",
      requestId: "request",
      status: 400,
      data: login,
    }),
  };
  const choice = { selected: "own", draft: false };
  const onOwn = branchView({ choice, refusals });
  assert.deepEqual(onOwn.foot, { kind: "no-login", data: login, owner: true });
  const theirsShown = branchView({
    follow: follow([agentSession({ id: "second" }), own]),
    refusals,
  });
  assert.deepEqual(theirsShown.foot, {
    kind: "composer",
    limit: undefined,
  });
});

test("the phone sheet expands only where a notice or a refusal replaces or surrounds the reader's composer", () => {
  const composer: AgentFoot = {
    kind: "composer",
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
