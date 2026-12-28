import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import { noLoginWords } from "../../../viewer/agent/no-login";
import { sendRefusal } from "../../../viewer/agent/refusals";
import { spentWords } from "../../../viewer/agent/spent";
import {
  carryAgentTab,
  handOffStart,
  takeAgentTab,
  takeStart,
} from "../../../viewer/agent/start-handoff";
import { agentStart } from "../../data/agent-fixtures";

// A Team pool names its day in the reader's time zone.
process.env.TZ = "UTC";

function refusal(reason: string, data?: unknown): ApiError {
  return new ApiError({
    code: "failed-precondition",
    reason,
    message: "The API's own sentence.",
    requestId: "request",
    status: 400,
    data,
  });
}

test("the spent notice names the reset and the minutes of each plan, and asks an owner for everyone else", () => {
  const free = {
    plan: "free" as const,
    resetsAt: "2026-10-01T00:00:00Z",
    minutes: 300,
  };
  assert.deepEqual(spentWords(free, true), {
    title: "Sessions resume on 1 Oct",
    detail: "This workspace used its 300 session minutes for September.",
    action: "Upgrade to Team",
  });
  assert.deepEqual(spentWords(free, false), {
    title: "Sessions resume on 1 Oct",
    detail:
      "This workspace used its 300 session minutes for September. Ask an owner to upgrade to Team.",
    action: undefined,
  });
  const team = {
    plan: "team" as const,
    resetsAt: "2026-10-15T09:00:00Z",
    minutes: 3600,
  };
  assert.deepEqual(spentWords(team, true), {
    title: "Sessions resume on 15 Oct",
    detail: "This workspace used its 3,600 session minutes.",
    action: "Open billing",
  });
  assert.equal(
    spentWords(team, false).detail,
    "This workspace used its 3,600 session minutes. Ask an owner to raise the overage limit.",
  );
  // A Free pool that resets on the first of January spent December's minutes.
  assert.match(
    spentWords({ ...free, resetsAt: "2027-01-01T00:00:00Z" }, true).detail,
    /for December\.$/,
  );
});

test("a refused send shows the notice of its reason, and every other reason stays the composer's", () => {
  const spent = {
    plan: "team",
    resetsAt: "2026-10-15T09:00:00Z",
    minutes: 3600,
  };
  assert.deepEqual(sendRefusal(refusal("agent-minutes-spent", spent)), {
    kind: "spent",
    spent,
  });
  const limited = sendRefusal(refusal("agent-sandbox-limit", { branches: [] }));
  assert.equal(limited?.kind, "limit");
  const login = { plan: "free", creditsSpent: true, resetsAt: null };
  assert.deepEqual(sendRefusal(refusal("agent-login-required", login)), {
    kind: "no-login",
    data: login,
  });
  // Data that this build cannot read still shows the notice, with no line.
  assert.deepEqual(
    sendRefusal(refusal("agent-login-required", { plan: "gold" })),
    { kind: "no-login", data: undefined },
  );
  // The page's pause line answers a pause, so the composer shows no failure.
  assert.deepEqual(sendRefusal(refusal("agent-messages-paused")), {
    kind: "paused",
  });
  assert.equal(sendRefusal(refusal("unavailable")), undefined);
  // A spent refusal whose data this build cannot read is the composer's own.
  assert.equal(
    sendRefusal(refusal("agent-minutes-spent", { plan: "gold" })),
    undefined,
  );
});

test("the no-login notice's line says what is spent, and only an owner at Team's overage limit gets Open billing", () => {
  const free = { plan: "free" as const, creditsSpent: true, resetsAt: null };
  const team = {
    plan: "team" as const,
    creditsSpent: true,
    resetsAt: "2026-10-15T09:00:00Z",
  };
  const cases: [string, ReturnType<typeof noLoginWords>, unknown][] = [
    [
      "Free with the trial credit used",
      noLoginWords(free, true),
      { detail: "Your trial credit is used.", openBilling: false },
    ],
    [
      "an owner at Team's overage limit",
      noLoginWords(team, true),
      {
        detail: "This workspace is at its overage limit until 15 Oct.",
        openBilling: true,
      },
    ],
    [
      "a member at Team's overage limit",
      noLoginWords(team, false),
      {
        detail: "This workspace is at its overage limit until 15 Oct.",
        openBilling: false,
      },
    ],
    [
      "no spent credits, as on a deployment without Mokly credits",
      noLoginWords({ ...team, creditsSpent: false, resetsAt: null }, true),
      { detail: undefined, openBilling: false },
    ],
    [
      "a refusal whose data this build cannot read",
      noLoginWords(undefined, true),
      { detail: undefined, openBilling: false },
    ],
  ];
  for (const [name, words, expected] of cases)
    assert.deepEqual(words, expected, name);
});

test("a start's answer goes once to the viewer of its own branch", () => {
  const created = agentStart();
  handOffStart(created);
  assert.equal(takeStart("project", "other/branch"), undefined);
  assert.equal(takeStart("project", created.branch.name), created);
  assert.equal(takeStart("project", created.branch.name), undefined);
});

test("a carried Agent tab goes once to the viewer of its own branch, and the viewer of another branch ends it", () => {
  carryAgentTab("project", "jo/lisbon-1234");
  // A viewer that names no branch yet, and a viewer of another project,
  // leave the carry.
  assert.equal(takeAgentTab("project", undefined), false);
  assert.equal(takeAgentTab("other", "jo/lisbon-1234"), false);
  assert.equal(takeAgentTab("project", "jo/lisbon-1234"), true);
  assert.equal(takeAgentTab("project", "jo/lisbon-1234"), false);
  carryAgentTab("project", "jo/lisbon-1234");
  assert.equal(takeAgentTab("project", "main"), false);
  assert.equal(takeAgentTab("project", "jo/lisbon-1234"), false);
});
