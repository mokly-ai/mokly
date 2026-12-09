import type { ReactNode } from "react";

import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch } from "../../../fixtures/agent-session";
import { Icon } from "../icons";
import { Action } from "../page-parts";

/**
 * What the branch line of the Agent tab draws after the route of Open pull
 * request refuses the press: one quiet line under the branch line, in the
 * tab's head, while Open pull request stays in the branch line for the
 * next press.
 */

/** The reasons with which the route of Open pull request refuses a press. */
export type PullRequestRefusal =
  | "github-sign-in-required"
  | "pull-request-no-commits"
  | "start-branch-missing"
  | "permission-denied";

/** Words around a name that reads in `code`, as the branch line draws one. */
function Named({
  name,
  words,
}: {
  name: string;
  words: { before: string; after: string };
}) {
  return (
    <>
      {words.before}
      <code title={name}>{name}</code>
      {words.after}
    </>
  );
}

const copy = agentCopy.pullRequestRefused;

/** The words of the line for each refusal. */
const refusalWords = {
  "github-sign-in-required": copy.signIn,
  "pull-request-no-commits": copy.noCommits,
  "start-branch-missing": (
    <Named name={agentBranch.from} words={copy.startBranchMissing} />
  ),
  "permission-denied": (
    <Named name={agentBranch.repository} words={copy.permissionDenied} />
  ),
} as const satisfies Record<PullRequestRefusal, ReactNode>;

/**
 * The line under the branch line after a refused Open pull request: the
 * problem glyph in the warning ink and what the member does next, which
 * wraps where it must. A refused GitHub sign-in ends the line with Sign in
 * with GitHub, which leads where the sign-in notice leads. Every other
 * refusal asks for a step outside Mokly, so its line has no action.
 */
export function PullRequestRefusedLine({
  refusal,
}: {
  refusal: PullRequestRefusal;
}) {
  const signIn = refusal === "github-sign-in-required";
  return (
    <div
      className="fo-agent-branch-refusal"
      data-action={signIn ? "sign-in" : undefined}
      role="status"
    >
      <span className="fo-agent-branch-refusal-words">
        <Icon name="problem" size={14} />
        <span>{refusalWords[refusal]}</span>
      </span>
      {signIn && (
        <Action
          instance="agent-pull-request-sign-in"
          label={agentCopy.github.action}
          to="product/account/sign-in"
          tone="quiet"
          size="sm"
          icon="github"
        />
      )}
    </div>
  );
}
