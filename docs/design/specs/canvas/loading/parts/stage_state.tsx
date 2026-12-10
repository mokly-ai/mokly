import type { ReactNode } from "react";

import { useRenderedAppearance } from "../../../parts/appearance.js";
import { EmptyState, LoadingState } from "../../../parts/stage_content.js";
import type { CanvasEntry, CanvasEntryKind } from "../../parts/entries.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { openingFrame, pickerFrames } from "../../parts/picked_frames.js";
import { EntryStatus, FramePicker, KindTag } from "../../parts/stage.js";

import type { PendingDetails } from "./details.js";

/** What the canvas holds in place of a section, and why. */
export type StageStateKind = "failed" | "loading" | "missing";

/** The selected entry of a stage state, and the frames that it shows. */
interface StageEntry {
  entry: CanvasEntry;
  frames: readonly CanvasFrameSpec[];
  /**
   * The frame that the picker shows: the selected frame of a variant set,
   * or by default the frame that a screen opens on.
   */
  picked?: string | undefined;
}

/**
 * The compact entry bar of an entry whose stage holds no section: its title
 * tag, a component's kind tag and its change status, as the stage draws
 * them, and the stage's frame picker, which lists the entry's frames in the
 * shell's order and opens on the picked frame. The catalogue index names the
 * entry's views, so the picker lists them before the entry's detail arrives.
 * As on the stage, a screen's picker opens on the frame that the screen
 * opens on, a variant set has a picker only once a frame is picked, and a
 * reading frame has none.
 */
function EntryBar({ entry, frames, picked }: StageEntry) {
  const scheme = useRenderedAppearance();
  const shown =
    picked ??
    (entry.kind === "screen" ? openingFrame(frames, scheme) : undefined);
  return (
    <div className="cv-entry-bar">
      <span className="cv-entry-title">
        <span className="cv-title-tag">{entry.title}</span>
        <KindTag entry={entry} />
        <EntryStatus entry={entry} name="entry-status" />
      </span>
      {shown === undefined ? null : (
        <FramePicker
          frames={pickerFrames(frames)}
          kind={entry.kind}
          picked={shown}
        />
      )}
    </div>
  );
}

/**
 * The canvas while it holds no section: the stage of an entry whose detail
 * loads or failed, or a route that matches no entry. The state stands on the
 * stage in the card of the home guidance. An entry's state keeps the compact
 * entry bar, which names the entry and picks its frame while the panel sheet
 * is closed.
 */
export function StageState({
  children,
  selected,
  state,
}: {
  children: ReactNode;
  /** The selected entry; none on a route that matches no entry. */
  selected?: StageEntry | undefined;
  state: StageStateKind;
}) {
  return (
    <>
      {selected === undefined ? null : <EntryBar {...selected} />}
      <div className="cv-view" data-cv-state={state}>
        <div className="cv-home">{children}</div>
      </div>
    </>
  );
}

/** What the stage's failure title calls each kind of entry, as the shell does. */
const NOUNS = {
  component: "component",
  document: "document",
  screen: "screen",
  "use-case": "user flow",
} as const satisfies Record<CanvasEntryKind, string>;

/**
 * The shipped state of the route's details in place of the section: while
 * they load, one busy status line; once one failed, the title that names the
 * entry's kind, with Try again, which loads them again.
 */
export function DetailsCard({
  details,
  kind,
}: {
  details: PendingDetails;
  kind: CanvasEntryKind;
}) {
  return details.status === "failed" ? (
    <EmptyState
      body="The catalogue is still available while you try again."
      linkLabel="Try again"
      title={`This ${NOUNS[kind]} could not be shown`}
      to={details.retry}
    />
  ) : (
    <LoadingState status="Loading preview…" />
  );
}

/**
 * The stage of a selected entry until all its route details arrive: the
 * compact entry bar, and in place of the section the shipped state of the
 * details.
 */
export function DetailsStage({
  details,
  ...selected
}: StageEntry & { details: PendingDetails }) {
  return (
    <StageState selected={selected} state={details.status}>
      <DetailsCard details={details} kind={selected.entry.kind} />
    </StageState>
  );
}
