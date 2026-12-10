import { useCallback } from "react";

import { AgentBranchLine } from "@mokly/ui/agent-branch-line";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { linkCause } from "../../components/link-cause";
import { ExternalLink } from "../../components/page-parts";
import { writeFailure } from "../../components/write-failure";
import { openAgentBranchPullRequest } from "../../data/agent-branches";
import type {
  AgentBranch,
  AgentBranchPullRequest,
} from "../../data/agent-branches";
import { settingsPath } from "../../navigation/paths";
import {
  alwaysSendable,
  nothingToDo,
  useWrite,
  writeLabel,
} from "../../settings/write";

import { agentCopy } from "./copy";
import { pullRequestCause, pullRequestOffer } from "./pull-request";
import { useGitHubSignIn } from "./sign-in";
import { branchCommits } from "./turn-shapes";

/**
 * The branch line under the tab row: the start branch, the branch's commits,
 * and what it offers of the pull request. A refused press reports its cause
 * by the Write failure rule, with the whole line as the control, in the
 * cloud's class of a refusal in the tab's head, which stays at rest too.
 */
export function BranchLine({
  projectId,
  branch,
  canAdd,
  signInRequired,
  onOpened,
}: {
  projectId: string;
  branch: AgentBranch;
  /** Whether the reader can add a session, and so press Open pull request. */
  canAdd: boolean;
  signInRequired: boolean;
  /** Put the pull request that the press answered into the branch read. */
  onOpened: (pullRequest: AgentBranchPullRequest) => void;
}) {
  const write = useWrite(nothingToDo, alwaysSendable);
  const signIn = useGitHubSignIn();
  const offer = pullRequestOffer({ branch, canAdd, signInRequired });
  const open = useCallback(
    () =>
      void write.run(async () =>
        onOpened(await openAgentBranchPullRequest(projectId, branch.id)),
      ),
    [write, onOpened, projectId, branch.id],
  );
  // A linked pull request ends the question that a refusal asked.
  const refused = offer.kind === "open" ? write.error : undefined;
  const cause = refused && pullRequestCause(refused);
  const label = writeLabel(
    {
      pending: write.pending,
      error: refused,
      answered: cause?.kind === "sign-in" || cause?.keepsLabel === true,
    },
    agentCopy.openPullRequest,
    agentCopy.openingPullRequest,
  );
  const commits = branchCommits(branch);
  const line = (
    <AgentBranchLine
      glyph={<AgentIcon name="branch" size={14} />}
      from={agentCopy.from}
      branch={branch.startBranch}
      // The branch read gives no commit count until the turns milestone adds
      // it; the line then says nothing of the commits rather than a count.
      commits={commits === undefined ? "" : agentCopy.commits(commits)}
      end={
        offer.kind === "link" ? (
          <ExternalLink
            to={offer.url}
            label={agentCopy.pullRequest(offer.number)}
          />
        ) : offer.kind === "open" ? (
          <Action
            label={label}
            tone="secondary"
            size="sm"
            singleLine
            write={write}
            operation={agentCopy.openingPullRequestHeard}
            onPress={open}
            testID="agent-open-pull-request"
          />
        ) : undefined
      }
    />
  );
  return (
    <div className="fo-agent-head-failure">
      {cause?.kind === "sign-in"
        ? linkCause({
            link: agentCopy.pullRequestRefused.signInLink,
            after: agentCopy.pullRequestRefused.signInAfter,
            href: settingsPath({ pane: "account" }),
            onPress: signIn.start,
            control: line,
          })
        : writeFailure(cause?.text, refused, line)}
    </div>
  );
}
