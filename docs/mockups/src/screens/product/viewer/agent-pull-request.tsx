import { MockLink } from "@mokly/mokly";

import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { causes, failureReference } from "../../../fixtures/product-states";

import { BranchLine } from "./agent-tabs";

/**
 * What the branch line of the Agent tab draws after the route of Open pull
 * request refuses the press. The branch line is the control that made the
 * write, so the refusal stands around it, under the tab row: the cause
 * directly above it, announced as an alert, and Details with the request
 * reference directly beneath it, through the registered write-failure
 * fragment, as every other refused write of the product.
 */

/**
 * The reasons with which the route of Open pull request refuses a press:
 * the four that the member answers outside the press, and `unavailable`,
 * which stands for every other refusal that the same press can pass.
 */
export type PullRequestRefusal =
  | "github-sign-in-required"
  | "pull-request-no-commits"
  | "start-branch-missing"
  | "permission-denied"
  | "unavailable";

/** A refusal that the fragment draws: every one but the refused sign-in. */
type FragmentRefusal = Exclude<PullRequestRefusal, "github-sign-in-required">;

const copy = agentCopy.pullRequestRefused;

/**
 * The cause of each refusal that the fragment draws. The panel words the
 * branch's own reasons, and the shared catalogue copy words the rest.
 */
const fragmentCauses = {
  "pull-request-no-commits": copy.noCommits,
  "start-branch-missing": copy.startBranchMissing,
  "permission-denied": causes.permission,
  unavailable: causes.busy,
} as const satisfies Record<FragmentRefusal, string>;

/**
 * The refusals that the same unchanged press cannot pass, after which Open
 * pull request keeps its label. Every other refusal reads Try again.
 */
const keepsLabel = new Set<FragmentRefusal>([
  "pull-request-no-commits",
  "start-branch-missing",
  "permission-denied",
]);

/**
 * The branch line after a refused Open pull request, with the commits of
 * the branch, in the cloud's class of a refusal in the tab's head. A
 * refused GitHub sign-in takes the link exception of the Write failure
 * rule: its cause offers Sign in with GitHub as the link at the start of
 * its sentence, which leads where the sign-in notice leads, so it has no
 * Details and Open pull request keeps its label. It takes the fragment's
 * shape, as the application draws it. Every other refusal goes through the
 * fragment, with the whole branch line in its control slot.
 */
export function RefusedBranchLine({
  refusal,
  commits,
  from,
}: {
  refusal: PullRequestRefusal;
  commits: number;
  /** The start branch, when it is not Cal's `calummoore/sydney-v1`. */
  from?: string;
}) {
  const start = from === undefined ? {} : { from };
  if (refusal === "github-sign-in-required")
    return (
      <div className="fo-agent-head-failure">
        <div className="fo-write-failure">
          <p className="fo-copy" role="alert">
            <MockLink to="product/account/sign-in">{copy.signIn.link}</MockLink>
            {copy.signIn.after}
          </p>
          <BranchLine commits={commits} pullRequest="offered" {...start} />
        </div>
      </div>
    );
  return (
    <div className="fo-agent-head-failure">
      <WriteFailure
        moklyInstance="agent-pull-request-failure"
        cause={fragmentCauses[refusal]}
        reference={failureReference}
        control={
          <BranchLine
            commits={commits}
            pullRequest={keepsLabel.has(refusal) ? "offered" : "retry"}
            {...start}
          />
        }
      />
    </div>
  );
}
