import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { CloudState } from "../../../fixtures/cloud-machine";
import { sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import { publication } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import type { LatestCommit } from "./latest-offer";
import type { BarPresence } from "./presence-person";
import type { AgentAccess, CommentsView } from "./published-viewer-types";
import { ViewerScreen, isPublishedPath } from "./screen";
import type { SlotMeta } from "./slots";
import { BranchSlot } from "./slots";
import { stageBody } from "./stage";
import { ThreadsPanel } from "./threads-panel";
import { StageNothingToShow } from "./view-sandbox-stage";

const meta = {
  default: { sha: publication.sha },
  empty: {},
  loading: {},
  error: {},
} as const satisfies Record<ScreenState, SlotMeta>;

/** A failed attempt still has its commit, which the pill names. */
export const failedMeta = { sha: publication.sha } as const satisfies SlotMeta;

/**
 * The standalone entry: the chrome names the branch, or waits for a read to
 * name it, and the stage holds its publication, or the one card a situation
 * without one draws.
 */
export function StandalonePage({
  state,
  viewport,
  screen,
  unpublished = <StageNothingToShow reference="branch" />,
  stage,
  latest,
  publicationMeta,
  account,
  workspace,
  project,
  subject = publication.branch,
  reference,
  unnamed = false,
  macApp,
  presence,
  access,
  comments,
  commentsTab,
  addressedView,
  cloud,
}: {
  state: ScreenState;
  viewport: Viewport;
  screen?: string;
  unpublished?: ReactNode;
  /** A card the stage owns for a situation the four states do not describe. */
  stage?: ReactNode;
  /**
   * The branch's newest commit, where the stage shows an earlier one, which
   * the chrome offers beside the commit it is already showing.
   */
  latest?: LatestCommit;
  /** What the chrome says about a publication no state above describes. */
  publicationMeta?: SlotMeta;
  /** Who the bar calls the reader, when it is not their own display name. */
  account?: AccountLabel;
  workspace?: string;
  project?: string;
  /**
   * The branch the page is about, when it is not the one Cal is reading, or
   * what the address named while no branch has resolved.
   */
  subject?: string;
  /**
   * What the chrome calls the reference, when the read never reached one.
   * It names no branch, so the pill draws no branch glyph beside it.
   */
  reference?: string;
  /**
   * Whether nothing names the reference yet: the address names none, as a
   * publication's address does, and no read has answered. The trigger waits
   * as its placeholder, and the heading names the project alone.
   */
  unnamed?: boolean;
  /** Whether the page draws the Mac app window around the viewer. */
  macApp?: boolean;
  /** The people who have the project open, which a ready viewer's bar shows. */
  presence?: BarPresence;
  /**
   * What the reader has of the agents panel, which is all by default. The
   * Threads panel draws its + for a reader who can add a thread.
   */
  access?: AgentAccess;
  /** The right panel on the Comments tab, with its pins and its view. */
  comments?: CommentsView;
  /** Whether the reader has the Comments tab, a reader with member access. */
  commentsTab?: boolean;
  /** The view that the address names, such as `desktop-light`. */
  addressedView?: string;
  /** What the cloud machine behind the reference does, where it has one. */
  cloud?: CloudState;
}) {
  const current: SlotMeta = publicationMeta ?? meta[state];
  const name = reference ?? subject;
  const body = stage ?? stageBody(state, unpublished);
  const shared = {
    id: "app/viewer/branch",
    state,
    screen,
    viewport,
    heading: unnamed ? sample.project : sample.project + " · " + subject,
    account,
    workspace,
    project,
    macApp,
  };
  if (isPublishedPath(state, body))
    return (
      <ViewerScreen
        {...shared}
        published
        {...(presence === undefined ? {} : { presence })}
        {...(access === undefined ? {} : { access })}
        {...(comments === undefined ? {} : { comments })}
        {...(commentsTab === undefined ? {} : { commentsTab })}
        {...(addressedView === undefined ? {} : { addressedView })}
        publishedSubject={{
          ...(cloud === undefined ? {} : { cloud: { state: cloud } }),
          label: name,
          meta: current,
          kind: "branch",
          ...(latest === undefined ? {} : { latest }),
        }}
      />
    );
  return (
    <ViewerScreen
      {...shared}
      {...(cloud === undefined ? {} : { cloud })}
      rail={
        <ThreadsPanel
          {...(unnamed || reference !== undefined
            ? {}
            : { reference: subject })}
          write={(access ?? "start") === "start"}
          split={false}
        />
      }
      publication={
        <BranchSlot
          viewport={viewport}
          name={unnamed ? undefined : name}
          meta={current}
          glyph={reference === undefined}
        />
      }
    >
      {body}
    </ViewerScreen>
  );
}
