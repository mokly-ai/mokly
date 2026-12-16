import assert from "node:assert/strict";
import { test } from "node:test";

import { apiDataReasons, parseErrorData } from "../api/error-data";

import {
  carried,
  linkId,
  running,
  starting,
  turn,
  uuid,
} from "./error-data-fixtures";

test("every reason that carries data reads the type the contract gives it", () => {
  assert.deepEqual([...apiDataReasons].sort(), Object.keys(carried).sort());
  for (const [reason, data] of Object.entries(carried))
    assert.deepEqual(parseErrorData(reason, data), { [reason]: data });
});

test("sandbox limit data keeps every session activity", () => {
  const activities = ["idle", "waiting", "running", "stopping"];
  const parsed = activities.map(
    (activity) =>
      parseErrorData("agent-sandbox-limit", {
        branches: [{ ...starting, session: { ...starting.session, activity } }],
      })["agent-sandbox-limit"]?.branches[0]?.session.activity,
  );
  assert.deepEqual(parsed, activities);
});

test("sandbox limit data keeps the session of each agent", () => {
  const agents = ["claude", "codex"];
  const parsed = agents.map(
    (agent) =>
      parseErrorData("agent-sandbox-limit", {
        branches: [{ ...starting, session: { ...starting.session, agent } }],
      })["agent-sandbox-limit"]?.branches[0]?.session.agent,
  );
  assert.deepEqual(parsed, agents);
});

test("sandbox limit data keeps zero and positive branch commit counts", () => {
  const counts = [0, 3];
  const parsed = counts.map(
    (commits) =>
      parseErrorData("agent-sandbox-limit", {
        branches: [{ ...starting, branch: { ...starting.branch, commits } }],
      })["agent-sandbox-limit"]?.branches[0]?.branch.commits,
  );
  assert.deepEqual(parsed, counts);
});

test("agent login refusal data keeps null and dated credit resets", () => {
  const data = [
    carried["agent-login-required"],
    { plan: "team", creditsSpent: true, resetsAt: "2027-01-01T00:00:00Z" },
  ];
  const parsed = data.map(
    (value) =>
      parseErrorData("agent-login-required", value)["agent-login-required"],
  );
  assert.deepEqual(parsed, data);
});

test("data whose values have another type is dropped, not assumed", () => {
  const malformed: [string, unknown][] = [
    ["version-conflict", { currentVersion: "2" }],
    ["version-conflict", { currentVersion: 2.5 }],
    ["duplicate-project", { existingProjectId: 7 }],
    ["duplicate-project", { existingProjectId: "" }],
    ["plan-required", { requiredPlan: "enterprise", feature: "sso" }],
    ["plan-required", { requiredPlan: "team" }],
    [
      "agent-login-required",
      { ...carried["agent-login-required"], plan: "unknown" },
    ],
    [
      "agent-login-required",
      { ...carried["agent-login-required"], creditsSpent: "true" },
    ],
    [
      "agent-login-required",
      { ...carried["agent-login-required"], resetsAt: "tomorrow" },
    ],
    [
      "agent-login-required",
      { ...carried["agent-login-required"], resetsAt: 1 },
    ],
    [
      "agent-minutes-spent",
      { ...carried["agent-minutes-spent"], plan: "unknown" },
    ],
    [
      "agent-minutes-spent",
      { ...carried["agent-minutes-spent"], resetsAt: "tomorrow" },
    ],
    ["agent-minutes-spent", { ...carried["agent-minutes-spent"], minutes: -1 }],
    ["agent-sandbox-limit", { branches: starting }],
    ["agent-sandbox-limit", { branches: [starting, null] }],
    ...[undefined, { kind: "trial", leftCents: 500 }].map(
      (credits): [string, unknown] => [
        "agent-sandbox-limit",
        {
          branches: [
            { ...starting, session: { ...starting.session, credits } },
          ],
        },
      ],
    ),
    [
      "agent-sandbox-limit",
      {
        branches: [
          { ...starting, session: { ...starting.session, activity: "paused" } },
        ],
      },
    ],
    ...["3", -1, 1.5].map((commits): [string, unknown] => [
      "agent-sandbox-limit",
      { branches: [{ ...starting, branch: { ...starting.branch, commits } }] },
    ]),
    [
      "agent-sandbox-limit",
      {
        branches: [
          { ...starting, session: { ...starting.session, agent: "gemini" } },
        ],
      },
    ],
    [
      "agent-sandbox-limit",
      {
        branches: [
          {
            ...starting,
            branch: {
              ...starting.branch,
              sandbox: { ...starting.branch.sandbox, step: "pulling" },
            },
          },
        ],
      },
    ],
    [
      "agent-sandbox-limit",
      {
        branches: [
          {
            branch: {
              ...running,
              sandbox: {
                ...running.sandbox,
                link: { id: linkId, online: "true" },
              },
            },
            session: turn,
          },
        ],
      },
    ],
    ["slug-taken", { field: "name", suggestedSlug: "mokly-team-2" }],
    ["slug-reserved", { field: "slug", suggestedSlug: "" }],
    ["build-ineligible", { cause: "draft-pull-request" }],
    ["build-already-active", { buildId: null }],
    ["build-already-published", { buildId: uuid }],
  ];
  for (const [reason, data] of malformed)
    assert.deepEqual(parseErrorData(reason, data), {}, reason);
});

for (const [label, field] of [
  ["missing", {}],
  ["unknown", { serve: "unknown" }],
] as const) {
  test(`sandbox limit details are dropped when the Serve state is ${label}`, () => {
    const branch = {
      ...running,
      sandbox: {
        ...running.sandbox,
        link: { id: linkId, online: true, ...field },
      },
    };
    assert.deepEqual(
      parseErrorData("agent-sandbox-limit", {
        branches: [{ branch, session: turn }],
      }),
      {},
    );
  });
}

test("only the fields of the reason's own type are kept", () => {
  assert.deepEqual(
    parseErrorData("build-already-active", {
      buildId: uuid,
      cause: "fork-pull-request",
    }),
    { "build-already-active": { buildId: uuid } },
  );
  assert.deepEqual(
    parseErrorData("agent-sandbox-limit", {
      branches: [
        { ...starting, branch: { ...starting.branch, title: "Unexpected" } },
      ],
      cause: "fork-pull-request",
    }),
    { "agent-sandbox-limit": { branches: [starting] } },
  );
});

test("data on a reason that carries none, or that is not an object, is ignored", () => {
  for (const [reason, data] of [
    ["not-found", { currentVersion: 2 }],
    ["brand-new", { currentVersion: 2 }],
    ["version-conflict", undefined],
    ["version-conflict", null],
    ["version-conflict", "2"],
    ["version-conflict", [2]],
  ] as const)
    assert.deepEqual(parseErrorData(reason, data), {}, reason);
});
