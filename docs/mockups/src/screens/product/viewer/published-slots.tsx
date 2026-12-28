import { Action } from "../page-parts";

import { AccountControl } from "./account-trigger";
import type { DrawnAccount } from "./account-trigger";
import { HistoryTrigger, MoreTrigger, ShareTrigger } from "./bar-actions";
import type { CheckedPullRequest } from "./check-panel";
import { CloudTrigger } from "./cloud-trigger";
import type { BarCloud } from "./cloud-trigger";
import { PickPrompt } from "./comments-pick";
import { LatestInBar } from "./latest-offer";
import type { LatestCommit } from "./latest-offer";
import { JoinedPill } from "./new-branch-trigger";
import type { PillMeta, ReferenceKind } from "./pill";
import { FollowChip } from "./presence-follow";
import type { BarPresence } from "./presence-person";
import { PresenceSlot } from "./presence-stack";
import { ProjectName, ProjectTrigger } from "./project-trigger";
import { slotBars, slotClass } from "./published-bar";
import type { SlotBar } from "./published-bar";
import { ReferenceTrigger } from "./reference-trigger";

/** The publication facts the cloud-owned package slots render. */
export interface PublishedSubject {
  label: string;
  /** The title of the thread that the branch belongs to, before the branch. */
  thread?: string;
  /**
   * What the pill says after the reference: the short SHA of the commit
   * that the stage shows, or none over live screens.
   */
  meta: PillMeta;
  /** The kind of reference the label names, which the pill's glyph shows. */
  kind: ReferenceKind;
  github?: boolean;
  /** The newest commit, where the stage shows an earlier one. */
  latest?: LatestCommit;
  /** The cloud machine behind the branch, where one runs, starts or waits. */
  cloud?: BarCloud;
  /** The pull request whose Mokly check the Changes section shows. */
  check?: CheckedPullRequest;
}

/**
 * One cloud action in a package slot that has no part of its own: the
 * registered Button through `Action`, compact, on one line and with no
 * catalogue link, so it stays the button that the application draws. The
 * renderer's static control theme reaches it, because the embedded layout
 * renders the slots in the screen's own React tree. The registered Button
 * takes its touch target from the drawing's viewport, not from the
 * composition, because a compact bar also fits a narrow desktop window. The
 * bar's own controls are the parts of `project-trigger.tsx`,
 * `reference-trigger.tsx`, `bar-actions.tsx` and `account-trigger.tsx`, which
 * the cloud's fallback bar draws too.
 */
function SlotButton({
  instance,
  label,
  tone = "quiet",
}: {
  instance: string;
  label: string;
  tone?: "quiet" | "secondary";
}) {
  return (
    <Action
      instance={instance}
      label={label}
      tone={tone}
      size="sm"
      singleLine
    />
  );
}

/**
 * The `topBarStart` slot: the quiet workspace and project switcher on the full
 * bar. The compact bar carries the project in More and draws nothing here, so
 * a phone leaves the slot empty and the package gives the centre column the
 * room after the mark. A desktop drawing still holds the full bar's switcher
 * there, hidden on its compact bar. A reader who is not signed in reads the
 * project's name there instead.
 */
export function PublishedSlotStart({
  viewport,
  workspace,
  project,
  signedIn = true,
}: {
  viewport: "mobile" | "desktop";
  workspace: string;
  project: string;
  signedIn?: boolean;
}) {
  return slotBars(viewport)
    .filter((bar) => !bar.compact)
    .map((bar) => (
      <div
        key={bar.part ?? "full"}
        className={slotClass("fo-package-slot-start", bar)}
      >
        <span className="fo-top-slot fo-top-project">
          {signedIn ? (
            <ProjectTrigger workspace={workspace} project={project} />
          ) : (
            <ProjectName workspace={workspace} project={project} />
          )}
        </span>
      </div>
    ));
}

/**
 * The `topBarCenter` slot: the publication pill, in the middle of the full bar
 * and right after the mark on the compact bar, with New branch's + joined to
 * its end where the reader can start a branch. The published viewer shows a
 * ready publication, or an agent branch's live screens. The full bar draws
 * the publication's GitHub and the offer of the newest commit beside the
 * pill, and then whom the reader follows; the compact bar's offer is a note
 * over the canvas. While a pick of a part runs on the Comments tab, its
 * prompt takes the place of all of them, in both compositions, until the
 * pick ends; `pickCancelTo` is the drawing that its Cancel leads to.
 */
export function PublishedSlotCenter({
  viewport,
  subject,
  presence,
  newBranch,
  pickCancelTo,
}: {
  viewport: "mobile" | "desktop";
  subject: PublishedSubject;
  /** The people who have the project open, where the drawing shows them. */
  presence?: BarPresence;
  /** Whether the reader can start a branch, which draws New branch's +. */
  newBranch: boolean;
  /** Where the running pick's Cancel leads, while a pick runs. */
  pickCancelTo?: string;
}) {
  return slotBars(viewport).map((bar) => (
    <div
      key={bar.part ?? "compact"}
      className={slotClass("fo-package-slot-center", bar)}
    >
      {pickCancelTo !== undefined ? (
        <PickPrompt viewport={viewport} bar={bar} cancelTo={pickCancelTo} />
      ) : (
        <span className="fo-package-publication">
          <JoinedPill bar={bar} newBranch={newBranch}>
            <ReferenceTrigger
              bar={bar}
              kind={subject.kind}
              reference={subject.label}
              meta={subject.meta}
              {...(subject.thread === undefined
                ? {}
                : { thread: subject.thread })}
            />
          </JoinedPill>
          {!bar.compact && subject.github && (
            <SlotButton instance="viewer-github" label="GitHub" />
          )}
          {!bar.compact && subject.latest !== undefined && (
            <LatestInBar latest={subject.latest} />
          )}
          {!bar.compact && presence?.following !== undefined && (
            <FollowChip person={presence.following} />
          )}
        </span>
      )}
    </div>
  ));
}

/**
 * One composition's end. Share takes the signal fill as the screen's one
 * primary action; under a panel, a sheet, the Agent tab or the Comments tab
 * it keeps the secondary tone, because the layer or the tab owns the
 * screen's actions. The people who have the project open come first, where
 * a drawing shows them, and then the full bar's cloud, for a branch with a
 * cloud machine.
 */
function EndSlot({
  bar,
  account,
  cloud,
  layered,
  presence,
  picking,
}: {
  bar: SlotBar;
  cloud: BarCloud | undefined;
  account: DrawnAccount;
  layered: boolean;
  presence: BarPresence | undefined;
  picking: boolean;
}) {
  return (
    <div className={slotClass("fo-package-slot-end", bar)}>
      {presence !== undefined && <PresenceSlot bar={bar} presence={presence} />}
      {bar.compact ? (
        !picking && <MoreTrigger />
      ) : (
        <>
          {cloud !== undefined && (
            <span className="fo-top-slot fo-top-fixed">
              <CloudTrigger cloud={cloud} />
            </span>
          )}
          <span className="fo-top-slot fo-top-fixed">
            <HistoryTrigger />
          </span>
          <span className="fo-top-slot fo-top-fixed">
            <ShareTrigger tone={layered ? "secondary" : "primary"} />
          </span>
          <span className="fo-top-slot fo-top-fixed">
            <AccountControl account={account} />
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The `topBarEnd` slot: History, Share and the account's avatar, or Sign in
 * for a reader who is not signed in, on the full bar, and one More menu on the compact
 * bar, which leaves its room to the prompt while a pick of a part runs. The
 * people of `presence` come first, and then the cloud of `cloud`, on the full
 * bar.
 */
export function PublishedSlotEnd({
  viewport,
  account,
  cloud,
  layered,
  presence,
  picking = false,
}: {
  viewport: "mobile" | "desktop";
  account: DrawnAccount;
  /** The cloud machine behind the open branch, where it has one. */
  cloud?: BarCloud | undefined;
  layered: boolean;
  /** The people who have the project open, where the drawing shows them. */
  presence?: BarPresence;
  /** Whether a pick of a part runs, whose prompt the centre slot holds. */
  picking?: boolean;
}) {
  return slotBars(viewport).map((bar) => (
    <EndSlot
      key={bar.part ?? "compact"}
      bar={bar}
      account={account}
      cloud={cloud}
      layered={layered}
      presence={presence}
      picking={picking}
    />
  ));
}
