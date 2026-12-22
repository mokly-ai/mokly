import type { Viewport } from "@mokly/mokly";

import { SiteLink } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";

import {
  JoinedPill,
  JoinedWaitingPill,
  newBranchPath,
} from "./new-branch-trigger";
import { Pill, PillChevron, PillState } from "./pill";
import type { PillMeta, ReferenceKind } from "./pill";
import { slotBars } from "./published-bar";
import { ReferenceTrigger, switcherPath } from "./reference-trigger";

/**
 * What the middle slot says about the commit that the stage shows: its short
 * SHA, once a read gives one.
 */
export type SlotMeta = PillMeta;

/** A pull request as the publication slot names it. */
export interface SlotPullRequest {
  number: string;
  title: string;
  author: string;
  github: string;
}

/**
 * The width of the reference's placeholder, in px: the 9rem frame that
 * `viewer-bar.css` gives the reference, which a branch name such as the one
 * Cal reads fills.
 */
const referenceFrameWidth = 144;

/**
 * The reference while nothing names it: a placeholder in the reference's own
 * frame, hidden from assistive technology like every placeholder. The frame
 * is the same in both compositions, so one placeholder serves both.
 */
function ReferencePlaceholder() {
  return (
    <span className="fo-top-reference">
      <ControlPlaceholder size="sm" width={referenceFrameWidth} />
    </span>
  );
}

/**
 * The publication pill of the cloud's bar, which opens the switcher: one pill
 * for each composition that the drawing's bar can show, with New branch's +
 * joined to its end where the reader can start a branch, because a start
 * needs no publication. A phone draws the compact bar only, and a desktop
 * drawing draws both for the switch in `viewer-bar.css` to show one.
 */
function SlotPill({
  viewport,
  kind,
  reference,
  meta,
  newBranch,
}: {
  viewport: Viewport;
  kind?: ReferenceKind;
  reference: string;
  meta: PillMeta;
  newBranch: boolean;
}) {
  return slotBars(viewport).map((bar) => (
    <JoinedPill
      key={bar.part ?? "compact"}
      bar={bar}
      newBranch={newBranch}
      to={newBranchPath}
    >
      <ReferenceTrigger
        bar={bar}
        kind={kind}
        reference={reference}
        meta={meta}
        to={switcherPath}
      />
    </JoinedPill>
  ));
}

/**
 * The branch and what the stage shows of it, in the pill that opens the
 * switcher. Until the address or a read names the reference, the pill holds
 * no control: the reference is its placeholder, with the SHA beside it once a
 * read gives one. A name that stands in for a reference no read has reached, such
 * as This build, draws no branch glyph and reads in sans. `newBranch` says
 * whether the reader can start a branch, which joins New branch's + to the
 * pill, in its waiting form while the pill waits.
 */
export function BranchSlot({
  viewport,
  name,
  meta,
  glyph = true,
  newBranch,
}: {
  viewport: Viewport;
  /** The reference's name, once the address or a read gives it. */
  name?: string;
  meta: SlotMeta;
  /** Whether the name is a branch's, so the pill draws the branch glyph. */
  glyph?: boolean;
  newBranch: boolean;
}) {
  if (name === undefined)
    return (
      <JoinedWaitingPill newBranch={newBranch}>
        <Pill waiting>
          <ReferencePlaceholder />
          <PillState meta={meta} />
        </Pill>
      </JoinedWaitingPill>
    );
  return (
    <SlotPill
      viewport={viewport}
      kind={glyph ? "branch" : undefined}
      reference={name}
      meta={meta}
      newBranch={newBranch}
    />
  );
}

/**
 * The publication slot while the route reads the project. The reference and
 * its commit are the project's to tell, so the pill holds no control: the
 * reference is a placeholder in its own frame and the SHA a bar in its own
 * place, both hidden from assistive technology like every placeholder. The pill keeps its frame and its
 * hairline around them. Where the configuration answer runs agents, whether
 * the reader can start a branch is the project's to tell too, so New branch's
 * + draws its waiting form in its most common place, joined to the pill. A
 * deployment without agents draws the pill alone.
 */
export function SlotPlaceholder() {
  return (
    <JoinedWaitingPill newBranch>
      <Pill waiting>
        <ReferencePlaceholder />
        <span className="fo-top-state" aria-hidden="true">
          <span className="fo-canvas-pill-rule" />
          <span className="mono-value">
            <TextBar width="4em" />
          </span>
          <PillChevron />
        </span>
      </Pill>
    </JoinedWaitingPill>
  );
}

/**
 * The pull request in the pill, and the pull request on GitHub beside the
 * pill in the full bar. `newBranch` says
 * whether the reader can start a branch, which joins New branch's + to the
 * pill.
 */
export function PullRequestSlot({
  viewport,
  pull,
  meta,
  newBranch,
}: {
  viewport: Viewport;
  pull: SlotPullRequest;
  /** What the pill says after the pull request. */
  meta: PillMeta;
  newBranch: boolean;
}) {
  return (
    <>
      <SlotPill
        viewport={viewport}
        kind="pullRequest"
        reference={pull.number + " " + pull.title}
        meta={meta}
        newBranch={newBranch}
      />
      {viewport === "desktop" && (
        <span className="fo-canvas-pill-extra fo-full-bar-only">
          <SiteLink href={pull.github} label="GitHub" />
        </span>
      )}
    </>
  );
}
