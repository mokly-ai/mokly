import type { ReactNode } from "react";

import { displayName } from "../../api/labels";
import type { Project, Session, User } from "../../api/types";
import { StatusBadge } from "../../components/controls";
import { AccountMenu } from "../../viewer/account-menu";
import type { AccountActions, AccountReader } from "../../viewer/account-menu";
import type { BarPlacement } from "../../viewer/bar";
import { changesCheck } from "../../viewer/check-card";
import {
  BarAction,
  ProjectTrigger,
  PullRequestLink,
  Slot,
  ViewLatest,
} from "../../viewer/chrome";
import { ReferenceTriggerWait } from "../../viewer/chrome-wait";
import type { ViewerSlots, ViewerView } from "../../viewer/host";
import { JoinedPill } from "../../viewer/new-branch-trigger";
import type { NewBranchPlace } from "../../viewer/new-branch-trigger";
import {
  PillMarkSlot,
  PublicationMeta,
  PublicationPill,
  PublicationTrigger,
} from "../../viewer/pill";
import type { PillShows, ReferenceKind } from "../../viewer/pill";
import type { PresenceSlotInput } from "../../viewer/presence-control";
import { FollowChip } from "../../viewer/presence-follow";
import { PresenceSlot } from "../../viewer/presence-stack";
import { shortSha } from "../../viewer/resolution";
import type { PanelId } from "../../viewer/selection";
import { publicationStatus, stateWords } from "../../viewer/state-words";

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
 * What the state beside the publication trigger says, in the reader's terms.
 * While a read runs, no state is known yet, so the pill draws its mark's
 * placeholder beside Loading. Then the subject's own status comes first: on
 * an agent branch, what the decision that chose the stage says of it, also
 * beside a build card, and for a build, the build's status. Otherwise the
 * publication's state.
 */
export function pillMeta(subject: ChromeSubject): {
  state?: PillShows;
  detail: string;
  sha?: string;
} {
  if (subject.resolving) return { detail: "Loading" };
  if (subject.status) return subject.status;
  if (subject.missing) {
    return { state: "failed", detail: "Publication unavailable" };
  }
  const publication = subject.publication;
  if (!publication) return { state: "none", detail: stateWords.none };
  return {
    ...publicationStatus(publication),
    sha: shortSha(publication.headSha),
  };
}

/** What the viewer screen hands each slot; every value comes from the API. */
export interface SlotInput {
  session: Session;
  project: Project;
  workspace?: string;
  subject: ChromeSubject;
  /** What the bar draws of New branch's +, joined to the pill. */
  newBranch: NewBranchPlace;
  /** Which of the package's two views the address selected. */
  view: ViewerView;
  panel?: PanelId;
  /**
   * Whether an overlay is open over the viewer: a panel, the settings
   * dialog or the New branch dialog.
   */
  overlayOpen: boolean;
  /** Whether the Agent tab is the right panel's current tab. */
  agentCurrent: boolean;
  /** Where the bar's composition puts each action, which More's rows follow. */
  placement: BarPlacement;
  /**
   * The menus are controlled above either slot implementation, and one of
   * them is open at most.
   */
  menuOpen: boolean;
  moreOpen: boolean;
  accountOpen: boolean;
  shareable: boolean;
  refs: SlotRefs;
  /** Each opener names its action, whichever control carried it. */
  onPanel: (panel: PanelId) => void;
  /** What the account rows do, in the account menu and in More. */
  account: AccountActions;
  onLatest?: () => void;
  /** The other people, while the reader, a member, takes part in presence. */
  presence?: PresenceSlotInput;
  onMoreOpen: (open: boolean) => void;
  onAccountOpen: (open: boolean) => void;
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
 * While nothing names the reference, the pill waits, and so does the +: the
 * read that names the reference also names the branch that the dialog starts
 * from.
 */
function waitingPlace(place: NewBranchPlace): NewBranchPlace {
  return place.kind === "hidden" ? place : { kind: "waiting" };
}

/**
 * The publication pill: one control that draws the compact bar's state mark,
 * the reference's glyph, the reference and the state that the full bar
 * shows, and opens the switcher. Until the address or a read names the
 * reference, the pill holds no control: the reference's placeholder in its
 * own frame, beside the state. New branch's + is joined to the pill's end
 * for a reader who can start a branch. Beside them, the full bar draws the
 * Changes badge, the pull request on GitHub and View latest, when each
 * applies, and then whom the reader follows.
 */
function publicationSlot(input: SlotInput): ReactNode {
  // A pull request's publication is also somebody's, so its author leads.
  const current = { ...pillMeta(input.subject), author: input.subject.author };
  const label = input.subject.label;
  const compact = input.placement.compact;
  return (
    <Slot name="switcher" slotRef={input.refs.switcher}>
      {label === undefined ? (
        <JoinedPill newBranch={waitingPlace(input.newBranch)}>
          <PublicationPill waiting>
            {compact && <PillMarkSlot state={current.state} />}
            <ReferenceTriggerWait />
            <PublicationMeta status={current} />
          </PublicationPill>
        </JoinedPill>
      ) : (
        <JoinedPill newBranch={input.newBranch}>
          <PublicationTrigger
            label={label}
            kind={referenceKind(input.subject)}
            status={current}
            open={input.panel === "switcher"}
            onOpen={() => input.onPanel("switcher")}
          />
        </JoinedPill>
      )}
      {!compact && input.view === "changes" && (
        <span className="fo-top-badge">
          <StatusBadge label="Changes" />
        </span>
      )}
      {!compact && input.subject.pullRequestUrl && (
        <span className="fo-canvas-pill-extra">
          <PullRequestLink url={input.subject.pullRequestUrl} />
        </span>
      )}
      {!compact && input.onLatest && <ViewLatest onOpen={input.onLatest} />}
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
 * people who have the project open. Each trigger and each
 * More row opens exactly one overlay under its action's name, and the control
 * that carries that action when the overlay closes is where focus returns.
 * The avatar and More open menus, whose account rows hold Settings. The shown
 * publication's Mokly check, when it has one, goes to the Changes tab.
 */
export function viewerSlots(input: SlotInput): ViewerSlots {
  const reader = accountLabel(input.session.user);
  return {
    people: input.presence && <PresenceSlot input={input.presence} />,
    project: (
      <ProjectTrigger
        workspace={input.workspace}
        project={input.project.name}
        open={input.panel === "projects"}
        onOpen={() => input.onPanel("projects")}
        slotRef={input.refs.projects}
      />
    ),
    publication: publicationSlot(input),
    history: (
      <BarAction
        label="History"
        testID="viewer-history"
        icon="history"
        open={input.panel === "history"}
        onPress={() => input.onPanel("history")}
        slot="history"
        slotRef={input.refs.history}
      />
    ),
    share: (
      <BarAction
        label="Share"
        testID="viewer-share"
        tone="secondary"
        filled={!input.overlayOpen && !input.agentCurrent}
        open={input.panel === "share"}
        disabled={!input.shareable}
        onPress={() => input.onPanel("share")}
        slot="share"
        slotRef={input.refs.share}
      />
    ),
    account: (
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
    check: changesCheck(input.subject.publication),
  };
}
