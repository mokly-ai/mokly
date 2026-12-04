import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import { pullRequest } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import { readyDetail } from "./pill";
import type { AgentAccess } from "./published-viewer";
import { StageUnpublishedPullRequest } from "./pull-request-stage";
import { ViewerScreen, isPublishedPath } from "./screen";
import type { SlotMeta, SlotPullRequest } from "./slots";
import { PullRequestSlot } from "./slots";
import { stageBody } from "./stage";

const meta = {
  default: {
    state: "ready",
    detail: readyDetail(pullRequest.published),
    sha: pullRequest.sha,
  },
  empty: { state: "none", detail: "Not published" },
  loading: { state: "none", detail: "Loading" },
  error: { state: "failed", detail: "Publication unavailable" },
} as const satisfies Record<ScreenState, SlotMeta>;

/**
 * A pull request entry: the chrome names the pull request and its author, and
 * the stage holds its publication with Changes preselected, or one card.
 */
export function PullRequestPage({
  state,
  viewport,
  pull = pullRequest,
  current = meta[state],
  screen,
  stage,
  account,
  access,
}: {
  state: ScreenState;
  viewport: Viewport;
  pull?: SlotPullRequest;
  current?: SlotMeta;
  /** An entry drawing one of the stage's own situations names itself. */
  screen?: string;
  /** A card the stage owns for a situation the four states do not describe. */
  stage?: ReactNode;
  /** Who the bar calls the reader, when it is not Cal. */
  account?: AccountLabel;
  /**
   * What the reader has of the agents panel, which is all by default. Both
   * bars draw New branch's + for a reader who can start a branch.
   */
  access?: AgentAccess;
}) {
  const title = pull.number + " " + pull.title;
  const body = stage ?? stageBody(state, <StageUnpublishedPullRequest />);
  const shared = {
    id: "product/viewer/pull-request",
    state,
    screen,
    viewport,
    account,
    heading: sample.project + " · " + title,
  };
  if (isPublishedPath(state, body))
    return (
      <ViewerScreen
        {...shared}
        published
        {...(access === undefined ? {} : { access })}
        view="changes"
        publishedSubject={{
          label: title,
          detail: pull.author + " · " + current.detail,
          sha: current.sha,
          kind: "pullRequest",
          changes: true,
          github: true,
          check: pull,
        }}
      />
    );
  return (
    <ViewerScreen
      {...shared}
      publication={
        <PullRequestSlot
          viewport={viewport}
          pull={pull}
          meta={current}
          newBranch={(access ?? "start") === "start"}
        />
      }
    >
      {body}
    </ViewerScreen>
  );
}
