import type { ReactNode } from "react";

import { displayName } from "../../api/labels";
import type { Project, Session, User } from "../../api/types";
import { AccountMenu, SignInControl } from "../../viewer/account-menu";
import type { AccountActions, AccountReader } from "../../viewer/account-menu";
import type { BarPlacement } from "../../viewer/bar";
import { changesCheck } from "../../viewer/check-card";
import {
  BarAction,
  ProjectName,
  ProjectTrigger,
  PullRequestLink,
  Slot,
} from "../../viewer/chrome";
import { PillMetaWait, ReferenceTriggerWait } from "../../viewer/chrome-wait";
import { CloudControl } from "../../viewer/cloud-status";
import type { CloudStatusInput } from "../../viewer/cloud-status";
import { HistoryControl } from "../../viewer/history-control";
import type { ViewerSlots } from "../../viewer/host";
import type { LatestOffer } from "../../viewer/latest";
import { LatestInBar, LatestNote } from "../../viewer/latest-commit";
import { PublicationPill, PublicationTrigger } from "../../viewer/pill";
import type { PillStatus, ReferenceKind } from "../../viewer/pill";
import type { PresenceSlotInput } from "../../viewer/presence-control";
import { FollowChip } from "../../viewer/presence-follow";
import { PresenceSlot } from "../../viewer/presence-stack";
import { shortSha } from "../../viewer/resolution";
import type { PanelId } from "../../viewer/selection";
import { ThreadsPanel } from "../../viewer/threads/threads-panel";
import type { ThreadsPanelInput } from "../../viewer/threads/threads-panel";

import type { SlotRefs } from "./carriers";
import { MoreMenu } from "./more-menu";
import type { ChromeSubject } from "./subject";

/**
 * What the account calls the reader: their whole display name, with their
 * address beneath it in the account rows, or their whole address, once, when
 * they have set no name. Every account is created by email, so a person who
 * has not set a name is named by their address.
 *
 * A reader who has set a name is called by it and nothing else on the avatar:
 * an accessible name that replaced their name with their address would leave
 * the name they chose unheard by a screen reader.
 */
export function accountLabel(user: User): AccountReader {
  const name = displayName(user);
  return name ? { name, address: user.email } : { name: user.email };
}

/**
 * What the pill shows beside the reference: the short SHA of the commit that
 * the stage shows. The subject's own status comes first: on an agent branch,
 * what the decision that chose the stage says of it, for a view sandbox its
 * head, and for a build its head. Otherwise the publication's head. The pill
 * names no state.
 */
export function pillMeta(subject: ChromeSubject): PillStatus {
  if (subject.status) return subject.status;
  const sha = shortSha(subject.publication?.headSha ?? null);
  return sha ? { sha } : {};
}

/** What the viewer screen hands each slot; every value comes from the API. */
export interface SlotInput {
  /** Absent for a reader who is not signed in. */
  session?: Session;
  project: Project;
  workspace?: string;
  subject: ChromeSubject;
  /** The Threads panel, for a reader who has it. */
  threads?: ThreadsPanelInput;
  panel?: PanelId;
  /**
   * Whether an overlay is open over the viewer: a panel, the settings
   * dialog or the New thread box.
   */
  overlayOpen: boolean;
  /** Whether the Agent tab is the right panel's current tab. */
  agentCurrent: boolean;
  /** Whether the Comments tab is the right panel's current tab. */
  commentsCurrent?: boolean;
  /** Where the bar's composition puts each action, which More's rows follow. */
  placement: BarPlacement;
  /**
   * The menus are controlled above either slot implementation, and one of
   * them is open at most.
   */
  menuOpen: boolean;
  moreOpen: boolean;
  accountOpen: boolean;
  cloudOpen: boolean;
  shareable: boolean;
  refs: SlotRefs;
  /** Each opener names its action, whichever control carried it. */
  onPanel: (panel: PanelId) => void;
  /** What the account rows do, in the account menu and in More. */
  account: AccountActions;
  /** The offer of the reference's newer commit, while the stage shows another. */
  latest?: LatestOffer;
  /** The other people, while the reader, a member, takes part in presence. */
  presence?: PresenceSlotInput;
  /** The cloud machine behind the open reference, where it has one. */
  cloud?: CloudStatusInput;
  onMoreOpen: (open: boolean) => void;
  onAccountOpen: (open: boolean) => void;
  onCloudOpen: (open: boolean) => void;
}

/**
 * The kind of reference the subject names, which the pill's glyph shows: the
 * pull request a publication came from, else its reference. A name that
 * stands in for a reference that no read has reached names neither.
 */
function referenceKind(subject: ChromeSubject): ReferenceKind | undefined {
  if (subject.pullRequestUrl || subject.ref?.kind === "pull-request")
    return "pullRequest";
  return subject.ref?.kind === "branch" ? "branch" : undefined;
}

/**
 * The publication pill: one control that draws the reference's glyph, the
 * reference and the short SHA that the full bar shows, or the thread that the
 * reference belongs to, and opens the palette's Threads tab. Until the
 * address or a read names the reference, the pill holds no control: the
 * reference's placeholder in its own frame, beside the SHA's. Beside it, the
 * full bar draws the pull request on GitHub and the offer of a newer commit, when each applies,
 * and then whom the reader follows.
 */
function publicationSlot(input: SlotInput): ReactNode {
  const current = pillMeta(input.subject);
  const label = input.subject.label;
  const compact = input.placement.compact;
  return (
    <Slot name="threads" slotRef={input.refs.threads}>
      {label === undefined ? (
        <PublicationPill waiting>
          <ReferenceTriggerWait />
          <PillMetaWait />
        </PublicationPill>
      ) : (
        <PublicationTrigger
          label={label}
          kind={referenceKind(input.subject)}
          thread={input.subject.thread}
          status={current}
          open={input.panel === "threads"}
          onOpen={() => input.onPanel("threads")}
        />
      )}
      {!compact && input.subject.pullRequestUrl && (
        <span className="fo-canvas-pill-extra">
          <PullRequestLink url={input.subject.pullRequestUrl} />
        </span>
      )}
      {!compact && input.latest && <LatestInBar offer={input.latest} />}
      {!compact && input.presence?.following && (
        <FollowChip
          person={input.presence.following}
          onStop={input.presence.onStop}
        />
      )}
    </Slot>
  );
}

/**
 * The five cloud actions composed into the package's top-bar slots, with the
 * More menu that carries the ones the placement groups, after the other
 * people who have the project open and the cloud of the open reference's
 * machine. Each trigger and each
 * More row opens exactly one overlay under its action's name, and the control
 * that carries that action when the overlay closes is where focus returns.
 * The avatar and More open menus, whose account rows hold Settings. A reader
 * who is not signed in gets the project's name in place of its trigger, and
 * Sign in in place of the avatar. A reader with member access gets the Threads
 * panel, which stands over the package's catalogue. The shown
 * publication's Mokly check, when it has one, goes to the Changes section.
 */
export function viewerSlots(input: SlotInput): ViewerSlots {
  const { session, workspace, project } = input;
  const reader = session && accountLabel(session.user);
  return {
    people: input.presence && <PresenceSlot input={input.presence} />,
    project: !session ? (
      <ProjectName workspace={workspace} project={project.name} />
    ) : (
      <ProjectTrigger
        workspace={workspace}
        project={project.name}
        open={input.panel === "projects"}
        onOpen={() => input.onPanel("projects")}
        slotRef={input.refs.projects}
      />
    ),
    publication: publicationSlot(input),
    threads: input.threads && <ThreadsPanel input={input.threads} />,
    cloud: input.cloud && (
      <CloudControl
        status={input.cloud}
        open={input.cloudOpen}
        another={input.menuOpen && !input.cloudOpen}
        onOpenChange={input.onCloudOpen}
      />
    ),
    history: (
      <HistoryControl
        testID="viewer-history"
        open={input.panel === "history"}
        onPress={() => input.onPanel("history")}
        slotRef={input.refs.history}
      />
    ),
    share: (
      <BarAction
        label="Share"
        testID="viewer-share"
        tone="secondary"
        filled={
          !input.overlayOpen && !input.agentCurrent && !input.commentsCurrent
        }
        open={input.panel === "share"}
        disabled={!input.shareable}
        onPress={() => input.onPanel("share")}
        slot="share"
        slotRef={input.refs.share}
      />
    ),
    account: !reader ? (
      <SignInControl
        onSignIn={input.account.onSignIn}
        slotRef={input.refs.account}
      />
    ) : (
      <AccountMenu
        reader={reader}
        open={input.accountOpen}
        another={input.menuOpen && !input.accountOpen}
        onOpenChange={input.onAccountOpen}
        actions={input.account}
        slotRef={input.refs.account}
      />
    ),
    more: <MoreMenu input={input} reader={reader} />,
    ...(input.placement.compact && input.latest
      ? { note: <LatestNote offer={input.latest} /> }
      : {}),
    check: changesCheck(input.subject.publication),
  };
}
