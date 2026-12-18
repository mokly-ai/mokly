import { Badge } from "@firna/ui/badge";

import { Action } from "../page-parts";

import { AccountTrigger } from "./account-trigger";
import type { AccountLabel } from "./account-trigger";
import { HistoryTrigger, MoreTrigger, ShareTrigger } from "./bar-actions";
import type { CheckedPullRequest } from "./check-panel";
import { CommentsToggle } from "./comments-toggle";
import { JoinedPill } from "./new-branch-trigger";
import type { PillMeta, ReferenceKind } from "./pill";
import { FollowChip } from "./presence-follow";
import type { BarPresence } from "./presence-person";
import { PresenceSlot } from "./presence-stack";
import { ProjectTrigger } from "./project-trigger";
import { slotBars, slotClass } from "./published-bar";
import type { SlotBar } from "./published-bar";
import { ReferenceTrigger } from "./reference-trigger";

/** The publication facts the cloud-owned package slots render. */
export interface PublishedSubject {
  label: string;
  /**
   * What the pill says the stage shows: the ready publication, with its SHA
   * and author, or the live screens, the start or the pause of an agent
   * branch's sandbox.
   */
  meta: PillMeta;
  /** The kind of reference the label names, which the pill's glyph shows. */
  kind: ReferenceKind;
  changes?: boolean;
  github?: boolean;
  latest?: boolean;
  /** The pull request whose Mokly check the Changes tab shows. */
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
 * there, hidden on its compact bar.
 */
export function PublishedSlotStart({
  viewport,
  workspace,
  project,
}: {
  viewport: "mobile" | "desktop";
  workspace: string;
  project: string;
}) {
  return slotBars(viewport)
    .filter((bar) => !bar.compact)
    .map((bar) => (
      <div
        key={bar.part ?? "full"}
        className={slotClass("fo-package-slot-start", bar)}
      >
        <span className="fo-top-slot fo-top-project">
          <ProjectTrigger workspace={workspace} project={project} />
        </span>
      </div>
    ));
}

/**
 * The `topBarCenter` slot: the publication pill, in the middle of the full bar
 * and right after the mark on the compact bar, with New branch's + joined to
 * its end where the reader can start a branch. The published viewer shows a
 * ready publication, or an agent branch's live screens. The full bar draws
 * the publication's Changes badge, GitHub and View latest beside the pill,
 * and then whom the reader follows.
 */
export function PublishedSlotCenter({
  viewport,
  subject,
  presence,
  newBranch,
}: {
  viewport: "mobile" | "desktop";
  subject: PublishedSubject;
  /** The people who have the project open, where the drawing shows them. */
  presence?: BarPresence;
  /** Whether the reader can start a branch, which draws New branch's +. */
  newBranch: boolean;
}) {
  return slotBars(viewport).map((bar) => (
    <div
      key={bar.part ?? "compact"}
      className={slotClass("fo-package-slot-center", bar)}
    >
      <span className="fo-package-publication">
        <JoinedPill bar={bar} newBranch={newBranch}>
          <ReferenceTrigger
            bar={bar}
            kind={subject.kind}
            reference={subject.label}
            meta={subject.meta}
          />
        </JoinedPill>
        {!bar.compact && subject.changes && (
          <span className="fo-top-badge">
            <Badge tone="neutral" size="sm">
              Changes
            </Badge>
          </span>
        )}
        {!bar.compact && subject.github && (
          <SlotButton instance="viewer-github" label="GitHub" />
        )}
        {!bar.compact && subject.latest && (
          <SlotButton
            instance="viewer-view-latest"
            label="View latest"
            tone="secondary"
          />
        )}
        {!bar.compact && presence?.following !== undefined && (
          <FollowChip person={presence.following} />
        )}
      </span>
    </div>
  ));
}

/**
 * One composition's end. Share takes the signal fill as the screen's one
 * primary action; under a panel, a sheet, the Agent tab or the comments
 * panel it keeps the secondary tone, because the layer, the tab or the panel
 * owns the screen's actions. The people who have the project open come
 * first, where a drawing shows them, and then the Comments control.
 */
function EndSlot({
  bar,
  account,
  layered,
  presence,
  comments,
}: {
  bar: SlotBar;
  account: AccountLabel;
  layered: boolean;
  presence: BarPresence | undefined;
  comments: boolean;
}) {
  return (
    <div className={slotClass("fo-package-slot-end", bar)}>
      {presence !== undefined && <PresenceSlot bar={bar} presence={presence} />}
      <CommentsToggle bar={bar} open={comments} />
      {bar.compact ? (
        <MoreTrigger />
      ) : (
        <>
          <span className="fo-top-slot fo-top-fixed fo-bar-label-only">
            <HistoryTrigger />
          </span>
          <span className="fo-top-slot fo-top-fixed fo-bar-glyph-only">
            <HistoryTrigger iconOnly />
          </span>
          <span className="fo-top-slot fo-top-fixed">
            <ShareTrigger tone={layered ? "secondary" : "primary"} />
          </span>
          <span className="fo-top-slot fo-top-fixed">
            <AccountTrigger account={account} />
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The `topBarEnd` slot: History, Share and the account's avatar on the full
 * bar, with History's label or its glyph alone as the bar's width holds, and
 * one More menu on the compact bar. The people of `presence` come first, and
 * the Comments control follows them.
 */
export function PublishedSlotEnd({
  viewport,
  account,
  layered,
  presence,
  comments,
}: {
  viewport: "mobile" | "desktop";
  account: AccountLabel;
  layered: boolean;
  /** The people who have the project open, where the drawing shows them. */
  presence?: BarPresence;
  /** Whether the comments panel shows, which the Comments control says. */
  comments: boolean;
}) {
  return slotBars(viewport).map((bar) => (
    <EndSlot
      key={bar.part ?? "compact"}
      bar={bar}
      account={account}
      layered={layered}
      presence={presence}
      comments={comments}
    />
  ));
}
