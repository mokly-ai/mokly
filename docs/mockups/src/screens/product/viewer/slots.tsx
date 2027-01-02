import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { threadOf } from "../../../fixtures/threads";
import { SiteLink } from "../page-parts";
import { ControlPlaceholder, GlyphPlaceholder, TextBar } from "../placeholders";

import { Pill, PillChevron, PillState, glyphSize } from "./pill";
import type { PillMeta, ReferenceKind } from "./pill";
import { slotBars } from "./published-bar";
import { ReferenceTrigger, threadsTabPath } from "./reference-trigger";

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
 * The pill while nothing names the reference: the loaded pill's parts in their
 * placeholder form, its glyph, its reference and its chevron, in one pill that
 * serves both compositions. The full bar's `state` holds its own chevron, so
 * the one beside it belongs to the compact bar, which hides the state.
 */
function WaitingPill({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: ReactNode;
}) {
  return (
    <Pill waiting>
      <span className="fo-canvas-pill-glyph" aria-hidden="true">
        <GlyphPlaceholder size={glyphSize} />
      </span>
      <ReferencePlaceholder />
      {state}
      {slotBars(viewport)
        .filter((bar) => bar.compact)
        .map((bar) => (
          <PillChevron key="compact" part={bar.part} />
        ))}
    </Pill>
  );
}

/**
 * The publication pill of the cloud's bar, which opens the threads: one pill
 * for each composition that the drawing's bar can show. A branch of a thread
 * reads as the thread's title before the branch. A phone draws the compact
 * bar only, and a desktop drawing draws both for the switch in
 * `viewer-bar.css` to show one.
 */
function SlotPill({
  viewport,
  kind,
  reference,
  meta,
}: {
  viewport: Viewport;
  kind?: ReferenceKind;
  reference: string;
  meta: PillMeta;
}) {
  const thread = kind === "branch" ? threadOf(reference)?.title : undefined;
  return slotBars(viewport).map((bar) => (
    <ReferenceTrigger
      key={bar.part ?? "compact"}
      bar={bar}
      kind={kind}
      reference={reference}
      meta={meta}
      to={threadsTabPath}
      {...(thread === undefined ? {} : { thread })}
    />
  ));
}

/**
 * The branch and what the stage shows of it, in the pill that opens the
 * palette's Threads tab. Until the address or a read names the reference, the pill holds
 * no control: the glyph and the reference are placeholders, with the SHA beside it once a
 * read gives one. A name that stands in for a reference no read has reached, such
 * as This build, draws no branch glyph and reads in sans.
 */
export function BranchSlot({
  viewport,
  name,
  meta,
  glyph = true,
}: {
  viewport: Viewport;
  /** The reference's name, once the address or a read gives it. */
  name?: string;
  meta: SlotMeta;
  /** Whether the name is a branch's, so the pill draws the branch glyph. */
  glyph?: boolean;
}) {
  if (name === undefined)
    return (
      <WaitingPill viewport={viewport} state={<PillState meta={meta} />} />
    );
  return (
    <SlotPill
      viewport={viewport}
      kind={glyph ? "branch" : undefined}
      reference={name}
      meta={meta}
    />
  );
}

/**
 * The publication slot while the route reads the project. The reference and
 * its commit are the project's to tell, so the pill holds no control: the
 * glyph and the reference are placeholders in their own frames and the SHA a
 * bar in its own place, both hidden from assistive technology like every placeholder. The pill keeps its frame and its
 * hairline around them.
 */
export function SlotPlaceholder({ viewport }: { viewport: Viewport }) {
  const state = (
    <span className="fo-top-state" aria-hidden="true">
      <span className="fo-canvas-pill-rule" />
      <span className="mono-value">
        <TextBar width="4em" />
      </span>
      <PillChevron />
    </span>
  );
  return <WaitingPill viewport={viewport} state={state} />;
}

/**
 * The pull request in the pill, and the pull request on GitHub beside the
 * pill in the full bar.
 */
export function PullRequestSlot({
  viewport,
  pull,
  meta,
}: {
  viewport: Viewport;
  pull: SlotPullRequest;
  /** What the pill says after the pull request. */
  meta: PillMeta;
}) {
  return (
    <>
      <SlotPill
        viewport={viewport}
        kind="pullRequest"
        reference={pull.number + " " + pull.title}
        meta={meta}
      />
      {viewport === "desktop" && (
        <span className="fo-canvas-pill-extra fo-full-bar-only">
          <SiteLink href={pull.github} label="GitHub" />
        </span>
      )}
    </>
  );
}
