import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import { sendRefusal } from "../../../viewer/agent/refusals";
import { spentWords } from "../../../viewer/agent/spent";
import { handOffStart, takeStart } from "../../../viewer/agent/start-handoff";
import { startSteps } from "../../../viewer/agent/start-steps";
import { agentBranch, agentStart } from "../../data/agent-fixtures";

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
  assert.deepEqual(sendRefusal(refusal("agent-login-required")), {
    kind: "no-login",
  });
  assert.equal(sendRefusal(refusal("unavailable")), undefined);
  // A spent refusal whose data this build cannot read is the composer's own.
  assert.equal(
    sendRefusal(refusal("agent-minutes-spent", { plan: "gold" })),
    undefined,
  );
});

test("Starting the sandbox draws each step done up to the step that the branch read reports", () => {
  const steps = (step: "cloning" | "installing" | "starting-screens" | null) =>
    startSteps(
      agentBranch({ sandbox: { state: "starting", step, link: null } }),
      "jo/project",
    )?.map((one) => one.label + ": " + one.state);
  assert.deepEqual(steps("installing"), [
    "Created the branch jo/london-1234: done",
    "Cloning jo/project: done",
    "Installing dependencies: running",
    "Starting live screens: waiting",
  ]);
  assert.deepEqual(steps("cloning")?.slice(1, 2), [
    "Cloning jo/project: running",
  ]);
  assert.equal(steps(null), undefined);
  assert.equal(
    startSteps(
      agentBranch({
        sandbox: { state: "running", step: "cloning", link: null },
      }),
      "jo/project",
    ),
    undefined,
  );
});

test("a start's answer goes once to the viewer of its own branch", () => {
  const created = agentStart();
  handOffStart(created);
  assert.equal(takeStart("project", "other/branch"), undefined);
  assert.equal(takeStart("project", created.branch.name), created);
  assert.equal(takeStart("project", created.branch.name), undefined);
});
