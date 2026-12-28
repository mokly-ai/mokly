import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { CloudState } from "../../../fixtures/cloud-machine";
import { sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import { pullRequest } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import type { BarPresence } from "./presence-person";
import type { AgentAccess, CommentsView } from "./published-viewer-types";
import { ViewerScreen, isPublishedPath } from "./screen";
import type { SlotMeta, SlotPullRequest } from "./slots";
import { PullRequestSlot } from "./slots";
import { stageBody } from "./stage";
import { ThreadsPanel } from "./threads-panel";
import { StageNothingToShow } from "./view-sandbox-stage";

const meta = {
  default: { sha: pullRequest.sha },
  empty: {},
  loading: {},
  error: {},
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
  presence,
  access,
  comments,
  cloud,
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
  /** The people who have the project open, which a ready viewer's bar shows. */
  presence?: BarPresence;
  /**
   * What the reader has of the agents panel, which is all by default. The
   * Threads panel draws its + for a reader who can add a thread.
   */
  access?: AgentAccess;
  /** The comments panel beside the stage, with its pins and its view. */
  comments?: CommentsView;
  /** What the cloud machine behind the reference does, where it has one. */
  cloud?: CloudState;
}) {
  const title = pull.number + " " + pull.title;
  const status = current;
  const body =
    stage ?? stageBody(state, <StageNothingToShow reference="pullRequest" />);
  const shared = {
    id: "app/viewer/pull-request",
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
        {...(comments === undefined ? {} : { comments })}
        view="changes"
        {...(presence === undefined ? {} : { presence })}
        publishedSubject={{
          ...(cloud === undefined ? {} : { cloud: { state: cloud } }),
          label: title,
          meta: status,
          kind: "pullRequest",
          github: true,
          check: pull,
        }}
      />
    );
  return (
    <ViewerScreen
      {...shared}
      {...(cloud === undefined ? {} : { cloud })}
      rail={
        <ThreadsPanel
          reference={title}
          write={(access ?? "start") === "start"}
          split={false}
        />
      }
      publication={
        <PullRequestSlot viewport={viewport} pull={pull} meta={status} />
      }
    >
      {body}
    </ViewerScreen>
  );
}
