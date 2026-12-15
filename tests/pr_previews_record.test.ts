import assert from "node:assert/strict";
import test from "node:test";

import { repositoryRoot } from "./helpers/fixture.js";
import {
  HEAD,
  OTHER_HEAD,
  pull,
  run,
  script,
  step,
} from "./helpers/pr_previews_scripts.js";

const check = script("check", "pull-request");
const record = (closed: boolean, fields: Record<string, unknown> = {}) => ({
  number: 71,
  head_sha: HEAD,
  closed,
  ...fields,
});

test("an open pull request at the head of its run gets a deploy", async () => {
  const result = await run(check, {
    record: record(false),
    pull: pull("open"),
    pullRequests: [{ number: 71 }],
  });
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.requests, [71]);
  assert.deepEqual(result.outputs, {
    action: "deploy",
    number: "71",
    "head-sha": HEAD,
    branch: "pr-71",
  });
});

test("a closed pull request loses its previews only when the API shows it closed", async () => {
  const closed = await run(check, {
    record: record(true),
    pull: pull("closed"),
  });
  assert.deepEqual(closed.failures, []);
  assert.equal(closed.outputs.action, "close");
  assert.equal(closed.outputs.branch, "pr-71");
  for (const current of [pull("open"), pull("closed", OTHER_HEAD)]) {
    const result = await run(check, { record: record(true), pull: current });
    assert.deepEqual(result.outputs, { action: "skip" });
    assert.equal(result.failures.length, 0);
    assert.equal(result.notices.length, 1);
  }
});

test("a pull request that moved to a newer commit or closed gets no deploy", async () => {
  for (const current of [pull("open", OTHER_HEAD), pull("closed")]) {
    const result = await run(check, {
      record: record(false),
      pull: current,
      pullRequests: [{ number: 71 }],
    });
    assert.deepEqual(result.outputs, { action: "skip" });
    assert.equal(result.failures.length, 0);
  }
});

test("a record that its run or its pull request does not confirm fails", async () => {
  for (const [label, options, reason] of [
    [
      "another commit",
      { record: record(false, { head_sha: OTHER_HEAD }) },
      /its run tested/u,
    ],
    [
      "a pull request of another run",
      { record: record(false), pullRequests: [{ number: 72 }] },
      /does not belong/u,
    ],
    [
      "no closed flag",
      { record: { number: 71, head_sha: HEAD } },
      /whether the pull request closed/u,
    ],
    ["no record file", { record: undefined }, /not readable/u],
    [
      "a fork",
      { record: record(true), pull: pull("closed", HEAD, "contributor/mokly") },
      /does not come from this repository/u,
    ],
  ] as const) {
    const result = await run(check, options);
    assert.equal(result.failures.length, 1, label);
    assert.match(result.failures[0]!, reason, label);
    assert.equal(result.outputs.action, undefined, label);
  }
});

test("a successful run without a record changes no preview and reads no pull request", async () => {
  for (const conclusion of ["success", "skipped"])
    for (const pullRequests of [[], [{ number: 71 }]]) {
      const result = await run(check, {
        env: { RECORD_FOUND: "false" },
        conclusion,
        pull: pull("open"),
        pullRequests,
      });
      assert.deepEqual(result.outputs, { action: "skip" }, conclusion);
      assert.deepEqual(result.requests, [], conclusion);
    }
});

test("a build that did not succeed reports while its pull request is open at its head", async () => {
  for (const conclusion of ["failure", "cancelled", "timed_out"]) {
    const result = await run(check, {
      record: record(false),
      pull: pull("open"),
      pullRequests: [{ number: 71 }],
      conclusion,
    });
    assert.deepEqual(result.failures, [], conclusion);
    assert.deepEqual(
      result.outputs,
      { action: "report", number: "71", "head-sha": HEAD, branch: "pr-71" },
      conclusion,
    );
  }
  for (const current of [pull("open", OTHER_HEAD), pull("closed")]) {
    const result = await run(check, {
      record: record(false),
      pull: current,
      pullRequests: [{ number: 71 }],
      conclusion: "failure",
    });
    assert.deepEqual(result.outputs, { action: "skip" });
  }
  // A close record counts only from a run that succeeded.
  const close = await run(check, {
    record: record(true),
    conclusion: "failure",
  });
  assert.deepEqual(close.outputs, { action: "skip" });
  assert.deepEqual(close.requests, []);
});

test("a run that stopped before its record reports for its one open pull request", async () => {
  const stopped = { env: { RECORD_FOUND: "false" }, conclusion: "failure" };
  const result = await run(check, {
    ...stopped,
    pull: pull("open"),
    pullRequests: [{ number: 71 }],
  });
  assert.deepEqual(result.outputs, {
    action: "report",
    number: "71",
    "head-sha": HEAD,
    branch: "pr-71",
  });
  assert.deepEqual(result.requests, [71]);
  for (const [label, pullRequests] of [
    ["no listed pull request", []],
    ["two listed pull requests", [{ number: 71 }, { number: 72 }]],
  ] as const) {
    const skipped = await run(check, { ...stopped, pullRequests });
    assert.deepEqual(skipped.outputs, { action: "skip" }, label);
    assert.deepEqual(skipped.requests, [], label);
  }
  for (const [label, current] of [
    ["a closed pull request", pull("closed")],
    ["a pull request at a newer commit", pull("open", OTHER_HEAD)],
    ["a fork", pull("open", HEAD, "contributor/mokly")],
  ] as const) {
    const skipped = await run(check, {
      ...stopped,
      pull: current,
      pullRequests: [{ number: 71 }],
    });
    assert.deepEqual(skipped.outputs, { action: "skip" }, label);
    assert.deepEqual(skipped.failures, [], label);
  }
});

test("each trusted change goes on only while its pull request has the state that it needs", async () => {
  // Each trusted job runs the one state check just before its change.
  const open = script("deploy-site", "open");
  for (const [job, id, expected] of [
    ["deploy-site", "open", "open"],
    ["deploy-preview", "open", "open"],
    ["report", "open", "open"],
    ["close-site", "closed", "closed"],
    ["close-site", "still-closed", "closed"],
    ["close-preview", "closed", "closed"],
    ["close-preview", "still-closed", "closed"],
  ] as const) {
    assert.equal(script(job, id), open, `${job}:${id}`);
    const env = {
      PULL_REQUEST: "71",
      HEAD_SHA: HEAD,
      EXPECTED_STATE: step(job, id).env?.EXPECTED_STATE ?? "",
      GITHUB_WORKSPACE: repositoryRoot,
    };
    for (const [state, sha] of [
      ["open", HEAD],
      ["closed", HEAD],
      ["open", OTHER_HEAD],
    ] as const) {
      const result = await run(open, { env, pull: pull(state, sha) });
      const current = state === expected && sha === HEAD;
      assert.deepEqual(
        result.outputs,
        { current: String(current) },
        `${job}:${id} with a pull request ${state} at ${sha}`,
      );
      assert.deepEqual(result.requests, [71]);
    }
  }
});
