import assert from "node:assert/strict";
import test from "node:test";

import { checkPullRequestState } from "../scripts/preview/pull-request-state.mjs";

const HEAD = "a".repeat(40);
const NEWER = "b".repeat(40);

/** A pull request whose state and head commit a test can change. */
function pullRequest(state: string, sha = HEAD) {
  const pull = { state, head: { sha } };
  const requests: unknown[] = [];
  const outputs: Record<string, string> = {};
  const notices: string[] = [];
  /** Run the check as a trusted step runs it, just before its change. */
  const check = (env: Record<string, string>) => {
    // Each step starts with no outputs.
    for (const name of Object.keys(outputs)) delete outputs[name];
    return checkPullRequestState({
      github: {
        rest: {
          pulls: {
            get: async (request) => {
              requests.push(request);
              return { data: structuredClone(pull) };
            },
          },
        },
      },
      context: { repo: { owner: "mokly-ai", repo: "mokly" } },
      core: {
        notice: (message) => notices.push(message),
        setOutput: (name, value) => (outputs[name] = value),
      },
      env: { PULL_REQUEST: "71", HEAD_SHA: HEAD, ...env },
    });
  };
  return { pull, check, requests, outputs, notices };
}

test("a deploy goes on only while its pull request is open at its head", async () => {
  for (const [state, sha, current] of [
    ["open", HEAD, true],
    ["closed", HEAD, false],
    ["open", NEWER, false],
  ] as const) {
    const api = pullRequest(state, sha);
    assert.equal(await api.check({ EXPECTED_STATE: "open" }), current);
    assert.deepEqual(
      api.outputs,
      current ? { current: "true", branch: "pr-71" } : { current: "false" },
    );
    assert.deepEqual(api.requests, [
      { owner: "mokly-ai", repo: "mokly", pull_number: 71 },
    ]);
    assert.equal(api.notices.length, current ? 0 : 1);
  }
});

test("a pull request that reopens before its cleanup keeps its preview", async () => {
  // The record check saw the pull request closed at HEAD.
  const api = pullRequest("closed");
  assert.equal(await api.check({ EXPECTED_STATE: "closed" }), true);
  assert.deepEqual(api.outputs, { current: "true", branch: "pr-71" });
  api.pull.state = "open";
  assert.equal(await api.check({ EXPECTED_STATE: "closed" }), false);
  assert.deepEqual(api.outputs, { current: "false" });
  assert.deepEqual(api.notices, [
    `Pull request #71 is open at ${HEAD}. This step needs it closed at ${HEAD}, so it changes nothing.`,
  ]);
});

test("a pull request that closes before a late failure report gets no report", async () => {
  // The record check saw the failed build of HEAD while the pull request was
  // open at HEAD.
  const api = pullRequest("open");
  api.pull.state = "closed";
  assert.equal(await api.check({ EXPECTED_STATE: "open" }), false);
  assert.deepEqual(api.outputs, { current: "false" });
  assert.deepEqual(api.notices, [
    `Pull request #71 is closed at ${HEAD}. This step needs it open at ${HEAD}, so it changes nothing.`,
  ]);
});

test("a missing or malformed input fails before any request", async () => {
  for (const env of [
    { EXPECTED_STATE: "" },
    { EXPECTED_STATE: "merged" },
    { EXPECTED_STATE: "open", PULL_REQUEST: "" },
    { EXPECTED_STATE: "open", PULL_REQUEST: "71a" },
    { EXPECTED_STATE: "open", HEAD_SHA: "abc" },
  ]) {
    const api = pullRequest("open");
    await assert.rejects(api.check(env), /needs PULL_REQUEST/u);
    assert.deepEqual(api.requests, [], JSON.stringify(env));
    assert.deepEqual(api.outputs, {});
  }
});
