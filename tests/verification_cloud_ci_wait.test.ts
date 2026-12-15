import assert from "node:assert/strict";
import test from "node:test";

import {
  CHECKOUT,
  HEAD,
  job,
  OTHER,
  run,
  wait,
  WORKFLOW,
} from "./helpers/cloud_ci_wait_api.js";

test("a repository other than the shared one passes at once without a request", async () => {
  const result = await wait({ env: { GITHUB_REPOSITORY_ID: "1495617572" } });
  assert.equal(result.status, 0);
  assert.deepEqual(result.requests, []);
  assert.equal(result.sleeps, 0);
  assert.equal(
    result.stdout,
    "::notice title=Cloud CI::owner/repository is not the shared repository, so Required CI waits for no private CI run.\n",
  );
});

test("the shared repository waits for Required cloud CI of its checkout, then passes", async () => {
  const result = await wait({
    runs: [[run(7, { status: "in_progress", conclusion: null })]],
    jobs: { 1007: [[job("in_progress", null)], [job("completed", "success")]] },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.sleeps, 1);
  assert.ok(
    result.requests.some(
      (request) =>
        request.url ===
        `${WORKFLOW}/runs?head_sha=${HEAD}&event=pull_request&exclude_pull_requests=true&per_page=100`,
    ),
  );
  assert.ok(
    result.requests.every(
      (request) => request.authorization === "Bearer token-value",
    ),
  );
  assert.equal(
    result.stdout,
    "Waiting for Required cloud CI of Cloud CI run https://github.example.test/runs/1007: in_progress.\n" +
      `Required cloud CI of Cloud CI run https://github.example.test/runs/1007 succeeded for checkout ${CHECKOUT}.\n`,
  );
});

test("Required cloud CI decides while the timing job still runs", async () => {
  const result = await wait({
    runs: [[run(7, { status: "in_progress", conclusion: null })]],
    jobs: {
      1007: [
        [
          job("completed", "success"),
          job("in_progress", null, "Cloud CI timing"),
        ],
      ],
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.sleeps, 0);
});

test("only the newest run of the same checkout decides", async () => {
  for (const [label, runs, jobs, status] of [
    [
      "a failure after an older success",
      [run(4), run(5)],
      {
        1004: [[job("completed", "success")]],
        1005: [[job("completed", "failure")]],
      },
      1,
    ],
    [
      "a newer success of another checkout of the same head",
      [run(4), run(6, { display_title: `Cloud CI pull_request ${OTHER}` })],
      {
        1004: [[job("completed", "failure")]],
        1006: [[job("completed", "success")]],
      },
      1,
    ],
    [
      "a newer fork run that waits for approval",
      [
        run(4),
        run(8, {
          conclusion: "action_required",
          display_title: `Cloud CI pull_request ${OTHER}`,
        }),
      ],
      { 1004: [[job("completed", "success")]], 1008: [[]] },
      0,
    ],
  ] as const) {
    const result = await wait({ runs: [runs], jobs });
    assert.equal(result.status, status, label);
    if (status === 1)
      assert.match(
        result.stderr,
        /concluded failure for checkout c{40}\.\nFix the failure, re-run the failed jobs of that run, then re-run this job\.\n$/u,
        label,
      );
  }
});

test("a run that completed without Required cloud CI fails", async () => {
  const result = await wait({
    runs: [[run(4, { conclusion: "action_required" })]],
    jobs: { 1004: [[]] },
  });
  assert.equal(result.status, 1);
  assert.equal(
    result.stderr,
    "Cloud CI run https://github.example.test/runs/1004 concluded action_required with no Required cloud CI result.\nApprove that run, then re-run this job.\n",
  );
});

test("the shared repository retries a missing workflow or run until the registration deadline", async () => {
  const late = await wait({
    workflow: [404, 404, 200],
    jobs: { 1007: [[job("completed", "success")]] },
  });
  assert.equal(late.status, 0, late.stderr);
  assert.equal(late.sleeps, 2);
  for (const [label, scenario, message] of [
    [
      "no workflow",
      { workflow: [404] },
      /^GitHub listed no cloud-ci\.yml workflow within/u,
    ],
    [
      "runs of another commit, event, or checkout",
      {
        runs: [
          [
            run(9, { event: "push" }),
            run(8, { head_sha: OTHER }),
            run(7, { display_title: `Cloud CI pull_request ${OTHER}` }),
          ],
        ],
      },
      new RegExp(
        `^No Cloud CI run of checkout ${CHECKOUT} of the pull_request event appeared`,
        "u",
      ),
    ],
  ] as const) {
    const result = await wait(scenario);
    assert.equal(result.status, 1, label);
    assert.match(result.stderr, message, label);
    assert.match(
      result.stderr,
      /Check that the Cloud CI workflow is enabled/u,
      label,
    );
    // A missing run fails well before a slow run would.
    assert.ok(result.sleeps > 0 && result.minutes < 120, label);
  }
  const manual = await wait({
    runs: [[]],
    env: { GITHUB_EVENT_NAME: "workflow_dispatch" },
  });
  assert.match(
    manual.stderr,
    /needs a manual run of Cloud CI on the same branch/u,
  );
});

test("a failed read is retried, and a job that never completes fails at the deadline", async () => {
  const result = await wait({
    runs: [500, [run(3, { status: "in_progress", conclusion: null })]],
    jobs: { 1003: [[job("queued", null)]] },
  });
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /^Could not read the Cloud CI runs: GitHub GET .* failed \(500\); the job needs actions: read\n/u,
  );
  assert.match(
    result.stderr,
    new RegExp(
      `Required cloud CI of checkout ${CHECKOUT} of the pull_request event did not complete within`,
      "u",
    ),
  );
  assert.match(
    result.stdout,
    /Waiting for Required cloud CI of .*1003: queued\./u,
  );
  // The wait outlasts the 120-minute limit of the longest Cloud CI job and
  // gives up before the 150-minute limit of the Required CI job.
  assert.ok(result.minutes >= 120 && result.minutes < 150, `${result.minutes}`);
});

test("missing or malformed inputs fail before any request", async () => {
  for (const env of [
    { CLOUD_CI_COMMIT: "" },
    { CLOUD_CI_COMMIT: "abc" },
    { GITHUB_SHA: "abc" },
    { GITHUB_REPOSITORY_ID: "" },
    { GITHUB_TOKEN: "" },
    { GITHUB_REPOSITORY: "repository" },
  ]) {
    const result = await wait({ env });
    assert.equal(result.status, 1, JSON.stringify(env));
    assert.equal(result.requests.length, 0);
    assert.match(result.stderr, /needs GITHUB_TOKEN, GITHUB_REPOSITORY/u);
  }
});
