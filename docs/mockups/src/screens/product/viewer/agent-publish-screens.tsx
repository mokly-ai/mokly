import type { Viewport } from "@mokly/mokly";

import {
  defaultBranch,
  publishCopy,
  publishedCommit,
  session,
} from "../../../fixtures/agent-session";
import { ExternalLink } from "../page-parts";

import { AgentEvent } from "./agent-log";
import { AgentPage, branchSubject } from "./agent-page";
import { FinishedPanel } from "./agent-session-panels";

/**
 * Publish and its results, after the turn that changed two files: the
 * commit on Cal's branch, the pull request that Publish opens on the
 * default branch, and the three refusals. Each is one screen component that
 * renders in both viewports.
 */

/** The folder of the Publish drawings. */
const publishPath = "product/viewer/standalone/agent/publish";

/** The session's change, which every Publish drawing shows on the stage. */
const edited = { edited: true } as const;

/** The default branch while a session is open on it. */
const onDefaultBranch = branchSubject(defaultBranch.name, true);

/**
 * Published: the commit on Cal's branch, with its link to GitHub. Nothing is
 * left to publish, so Publish leaves the foot.
 */
export function AgentPublishScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={publishPath}
      stage={edited}
      panel={
        <FinishedPanel
          viewport={viewport}
          publish={null}
          after={
            <AgentEvent
              glyph="commit"
              link={
                <ExternalLink
                  to={publishedCommit.url}
                  label={publishCopy.commit}
                />
              }
            >
              {publishCopy.published(session.branch)}{" "}
              <code>{publishedCommit.sha}</code>
            </AgentEvent>
          }
        />
      }
    />
  );
}

/**
 * On the default branch, Publish opened a pull request from a new branch,
 * and the session moved to that branch for its next Publish.
 */
export function AgentPullRequestScreen({ viewport }: { viewport: Viewport }) {
  const pull = defaultBranch.pullRequest;
  return (
    <AgentPage
      viewport={viewport}
      screen={publishPath + "/pull-request"}
      subject={onDefaultBranch}
      stage={edited}
      panel={
        <FinishedPanel
          viewport={viewport}
          publish={null}
          after={
            <AgentEvent
              glyph="pullRequest"
              link={
                <ExternalLink to={pull.url} label={publishCopy.pullRequest} />
              }
            >
              {publishCopy.opened} from <code>{pull.branch}</code>
            </AgentEvent>
          }
        />
      }
    />
  );
}

/** The branch moved since the session started, so Publish asks for an update. */
export function AgentMovedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={publishPath + "/moved"}
      stage={edited}
      panel={<FinishedPanel viewport={viewport} publish={{ kind: "moved" }} />}
    />
  );
}

/** GitHub's branch protection refused the commit, so a pull request is the way. */
export function AgentProtectedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={publishPath + "/protected"}
      stage={edited}
      panel={
        <FinishedPanel viewport={viewport} publish={{ kind: "protected" }} />
      }
    />
  );
}

/** The App may not write to the repository yet, so Publish waits for it. */
export function AgentPermissionScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={publishPath + "/permission"}
      stage={edited}
      panel={
        <FinishedPanel
          viewport={viewport}
          publish={{ kind: "permission", branch: session.branch }}
        />
      }
    />
  );
}

/**
 * Publish's write on the default branch, which opens a pull request: the
 * control is busy until GitHub answers, and the line under it says what it
 * does.
 */
export function AgentPublishingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen="product/viewer/standalone/agent/publishing"
      subject={onDefaultBranch}
      stage={edited}
      panel={
        <FinishedPanel
          viewport={viewport}
          publish={{
            kind: "busy",
            branch: defaultBranch.name,
            pullRequest: true,
          }}
        />
      }
    />
  );
}
