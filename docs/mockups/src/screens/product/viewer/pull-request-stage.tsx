/**
 * The cards a pull request alias with nothing published shows in place of a
 * view sandbox: the pull request that is closed or merged, and the pull
 * request from a fork.
 */

import { Action, StateMessage } from "../page-parts";

import { threadsTabPath } from "./reference-trigger";
import { StageCard } from "./stage-card";

/**
 * A pull request that is closed or merged, with nothing published. A closed
 * pull request gets no new build, so the card names its state and offers
 * another thread, never a way to publish it.
 */
export function StageClosedPullRequest({
  merged = false,
}: {
  merged?: boolean;
}) {
  return (
    <StageCard>
      <StateMessage
        title={
          merged
            ? "This pull request was merged"
            : "This pull request is closed"
        }
        icon="pullRequest"
        action={
          <Action
            instance="stage-closed-choose-publication"
            label="Choose another thread"
            to={threadsTabPath}
            tone="primary"
            size="md"
          />
        }
      />
    </StageCard>
  );
}

/**
 * An open pull request from a fork, with nothing published. Builds never run
 * for a fork, so the card names the fact, says what the reader can do instead
 * and offers another thread, with no way to publish it, no one to ask and no CI
 * guide.
 */
export function StageForkPullRequest() {
  return (
    <StageCard>
      <StateMessage
        title="This pull request is from a fork"
        icon="pullRequest"
        action={
          <Action
            instance="stage-fork-choose-publication"
            label="Choose another thread"
            to={threadsTabPath}
            tone="primary"
            size="md"
          />
        }
      >
        Review this pull request’s screens locally.
      </StateMessage>
    </StageCard>
  );
}
