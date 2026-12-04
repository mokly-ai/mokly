import type { Viewport } from "@mokly/mokly";

import type { PublicationState } from "../../../fixtures/publications";
import { SiteLink } from "../page-parts";
import { WaitingDot } from "../placeholder-rows";
import { ControlPlaceholder, TextBar } from "../placeholders";

import {
  JoinedPill,
  JoinedWaitingPill,
  newBranchPath,
} from "./new-branch-trigger";
import { Pill, PillChevron, PillDot, PillState } from "./pill";
import type { ReferenceKind } from "./pill";
import { slotBars } from "./published-bar";
import { ReferenceTrigger, switcherPath } from "./reference-trigger";

/** What the middle slot says about the publication or build the stage shows. */
export interface SlotMeta {
  state: PublicationState;
  detail: string;
  sha?: string;
}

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
 * The class that shows a part in the compact bar only. A phone draws the
 * compact bar alone, so its parts need none.
 */
function compactPart(viewport: Viewport) {
  return viewport === "mobile" ? undefined : ("fo-compact-bar-only" as const);
}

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
  meta: SlotMeta;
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
 * no control: the reference is its placeholder, and the state beside it keeps
 * its words. A name that stands in for a reference no read has reached, such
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
          <PillDot state={meta.state} part={compactPart(viewport)} />
          <ReferencePlaceholder />
          <PillState state={meta.state} detail={meta.detail} sha={meta.sha} />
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
 * its state are the project's to tell, so the pill holds no control: the
 * reference is a placeholder in its own frame and the state is a dot and a
 * bar in its own line, both hidden from assistive technology like every
 * placeholder. The pill keeps its frame, its hairline and its chevron around
 * them. Whether the reader can start a branch is the project's to tell too,
 * so New branch's + draws its waiting form in its most common place, joined
 * to the pill.
 */
export function SlotPlaceholder({ viewport }: { viewport: Viewport }) {
  return (
    <JoinedWaitingPill newBranch>
      <Pill waiting>
        <PillDot part={compactPart(viewport)} />
        <ReferencePlaceholder />
        <span className="fo-top-state" aria-hidden="true">
          <span className="fo-canvas-pill-rule" />
          <WaitingDot />
          <span className="fo-top-state-detail">
            <TextBar width="6em" />
          </span>
          <PillChevron />
        </span>
      </Pill>
    </JoinedWaitingPill>
  );
}

/**
 * The pull request in the pill, with its author beside the state, and the
 * pull request on GitHub beside the pill in the full bar. `newBranch` says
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
  meta: SlotMeta;
  newBranch: boolean;
}) {
  return (
    <>
      <SlotPill
        viewport={viewport}
        kind="pullRequest"
        reference={pull.number + " " + pull.title}
        meta={{ ...meta, detail: pull.author + " · " + meta.detail }}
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
