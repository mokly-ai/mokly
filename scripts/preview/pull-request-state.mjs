/**
 * The late check of the trusted PR Previews jobs. A job of that workflow can
 * wait for a runner or for another job of the same preview, and the pull
 * request can close, reopen, or move to a new commit in that time. Just
 * before each change of a preview or of its comment, the job runs this check
 * through `actions/github-script` with the state and the head commit that the
 * change needs. The change goes on only while the pull request has both.
 */

const STATES = ["open", "closed"];

/**
 * Read the pull request, and set the step output `current` to whether it is
 * in `EXPECTED_STATE` at the commit `HEAD_SHA`. Write a notice when it is
 * not. When it is, also set `branch` to `pr-<number>`, the only Cloudflare
 * branch that the change may touch. Resolve to the value of `current`. Reject
 * when an input is not set or GitHub does not return the pull request.
 */
export async function checkPullRequestState({ github, context, core, env }) {
  const number = env.PULL_REQUEST ?? "";
  const head = env.HEAD_SHA ?? "";
  const expected = env.EXPECTED_STATE ?? "";
  if (
    !/^[1-9][0-9]*$/u.test(number) ||
    !/^[0-9a-f]{40}$/u.test(head) ||
    !STATES.includes(expected)
  )
    throw new Error(
      "The state check needs PULL_REQUEST, a pull request number, HEAD_SHA, a 40-character commit, and EXPECTED_STATE, open or closed.",
    );
  const { data: pull } = await github.rest.pulls.get({
    owner: context.repo.owner,
    repo: context.repo.repo,
    pull_number: Number(number),
  });
  const current = pull.state === expected && pull.head?.sha === head;
  if (!current)
    core.notice(
      `Pull request #${number} is ${pull.state} at ${pull.head?.sha}. This step needs it ${expected} at ${head}, so it changes nothing.`,
    );
  core.setOutput("current", String(current));
  if (current) core.setOutput("branch", `pr-${number}`);
  return current;
}
