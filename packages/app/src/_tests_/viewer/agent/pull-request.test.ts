import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import {
  pullRequestCause,
  pullRequestOffer,
} from "../../../viewer/agent/pull-request";
import { agentBranch } from "../../data/agent-fixtures";

function refusal(reason: string): ApiError {
  return new ApiError({
    code: "failed-precondition",
    reason,
    message: "The API's own sentence.",
    requestId: "request",
    status: 400,
  });
}

const onGitHub = agentBranch({ onGitHub: true, commits: 1 });
const url = "https://github.com/jo/project/pull/5";

test("the branch line offers Open pull request only where a press can pass", () => {
  const offer = (over: Partial<Parameters<typeof pullRequestOffer>[0]>) =>
    pullRequestOffer({
      branch: onGitHub,
      canAdd: true,
      signInRequired: false,
      ...over,
    });
  assert.deepEqual(offer({}), { kind: "open" });
  assert.deepEqual(offer({ branch: agentBranch({ onGitHub: false }) }), {
    kind: "none",
  });
  // A new thread's branch is on GitHub before its first commit.
  assert.deepEqual(
    offer({ branch: agentBranch({ onGitHub: true, commits: 0 }) }),
    { kind: "none" },
  );
  assert.deepEqual(offer({ canAdd: false }), { kind: "none" });
  assert.deepEqual(offer({ signInRequired: true }), { kind: "none" });
  // A closed pull request leaves Open pull request, as after a merge.
  assert.deepEqual(
    offer({
      branch: agentBranch({
        onGitHub: true,
        commits: 1,
        pullRequest: { number: 5, state: "closed", url },
      }),
    }),
    { kind: "open" },
  );
});

test("an open pull request is linked, also for a reader who cannot press", () => {
  const branch = agentBranch({
    onGitHub: true,
    pullRequest: { number: 5, state: "open", url },
  });
  assert.deepEqual(
    pullRequestOffer({ branch, canAdd: false, signInRequired: true }),
    { kind: "link", number: 5, url },
  );
});

test("each refusal of Open pull request says its cause and keeps or changes the label", () => {
  assert.deepEqual(pullRequestCause(refusal("github-sign-in-required")), {
    kind: "sign-in",
  });
  const cases: [string, string, boolean][] = [
    [
      "pull-request-no-commits",
      "This branch has no new commits on GitHub. Ask Claude to push a change.",
      true,
    ],
    [
      "start-branch-missing",
      "The start branch is no longer on GitHub. Restore it to open the pull request.",
      true,
    ],
    ["permission-denied", "You don’t have permission to do that.", true],
    ["unavailable", "Mokly is busy. Try again in a moment.", false],
    ["internal-error", "Something went wrong. Try again.", false],
  ];
  for (const [reason, text, keepsLabel] of cases)
    assert.deepEqual(
      pullRequestCause(refusal(reason)),
      { kind: "line", text, keepsLabel },
      reason,
    );
});
