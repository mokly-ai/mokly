import type { ReactNode } from "react";

import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import { useDesignInstance } from "../../library/composition.js";
import { changeStatusBadge } from "../../library/controls/change-status.js";
import type { CompareModesProps } from "../../library/panels/compare-modes.js";
import { useRenderedAppearance } from "../../parts/appearance.js";
import {
  DepictedViewScope,
  type DepictedView,
} from "../../parts/depicted_view.js";

import type { CanvasEntry } from "./entries.js";
import { stageTags, type CanvasFrameSpec } from "./frames.js";
import { LateStatus } from "./late_frames.js";
import { openingFrame, pickerFrames } from "./picked_frames.js";
import { drawnFrame, type DrawnSelection } from "./selection.js";
import { useSheetPan, type SheetPan } from "./sheet_pan.js";
import { StageFrame, type FrameActiveState } from "./stage_frame.js";

/** A compare mode of the Changes tab. */
type CompareMode = CompareModesProps["mode"];

/**
 * The entry's change status, as the section head and the entry bar show it,
 * also the entry bar of a stage that holds no section.
 */
export function EntryStatus({
  entry,
  name,
}: {
  entry: CanvasEntry;
  name: string;
}) {
  const instance = useDesignInstance(name);
  return entry.status === undefined ? null : (
    <changeStatusBadge.Component
      moklyInstance={instance}
      status={entry.status}
    />
  );
}

/**
 * The component kind tag beside a component's title, in the section head and
 * the entry bar, also the entry bar of a stage that holds no section.
 */
export function KindTag({ entry }: { entry: CanvasEntry }) {
  return entry.kind === "component" ? (
    <span className="cv-kind-tag">
      <CanvasGlyph name="component" size={13} />
      Component
    </span>
  ) : null;
}

/** A glyph of the frame picker, which the picked frame's kind shows. */
function PickerGlyph({ glyph }: { glyph: "component" | "desktop" | "mobile" }) {
  return (
    <span aria-hidden="true" className="cv-frame-pick-glyph" data-glyph={glyph}>
      <CanvasGlyph name={glyph} size={13} />
    </span>
  );
}

/**
 * The frame picker of the compact form: a native select of the entry's
 * frames over a drawn pill, which shows the picked frame in place, with the
 * picked screen frame's viewport glyph, or a variant set's component glyph.
 * A use case's picker lists its steps, one shown frame each.
 */
export function FramePicker({
  frames,
  kind,
  picked,
}: {
  frames: readonly Pick<CanvasFrameSpec, "id" | "label">[];
  kind: CanvasEntry["kind"];
  picked: string;
}) {
  return (
    <label className="cv-frame-pick">
      {kind === "component" ? (
        <PickerGlyph glyph="component" />
      ) : (
        <>
          <PickerGlyph glyph="mobile" />
          <PickerGlyph glyph="desktop" />
        </>
      )}
      <select aria-label="Frame" data-cv-frame-pick="" defaultValue={picked}>
        {frames.map((frame) => (
          <option key={frame.id} value={frame.id}>
            {frame.label}
          </option>
        ))}
      </select>
      <CanvasGlyph name="chevron" size={14} />
    </label>
  );
}

interface CanvasStageProps {
  entry: CanvasEntry;
  frames: readonly CanvasFrameSpec[];
  /** The stage's zoom in percent, as the zoom pill shows it. */
  zoom: number;
  /** A Markdown document, which the canvas holds fixed at the stage's height. */
  fixed?: boolean | undefined;
  /**
   * Panned onto the first frame, as after zooming in, or onto the end of the
   * first row, Mobile · Light, as after selecting on it; centred otherwise.
   */
  pan?: "end" | "start" | undefined;
  /**
   * How the canvas of a phone pans the drawn selection above the panel
   * sheet. By default, on the Browse tab and on Inspect, while the panel
   * sheet is open, the selection's frame moves up the least distance that
   * puts the selection's box, its tags, and the highlight labels at its
   * depth 8px above the top of the sheet at its first height, also while
   * the sheet is expanded. Where those marks do not fit between the entry
   * bar and that place, it moves until the top of the selection's name tag,
   * or of a selected frame's label, meets the bottom of the entry bar, and
   * the lower part of the marks stays under the sheet. `kept` keeps that pan
   * with the sheet closed. A desktop render, the Changes tab, and a stage
   * without a drawn selection keep the rest position.
   */
  sheetPan?: SheetPan | undefined;
  /**
   * The frame that the compact form picks: by default, the frame that holds
   * the selection, else the frame that a screen opens on, its Mobile frame
   * in the scheme that the artboard renders in. A variant set shows its
   * picked frame alone with the frame picker, and the whole set without one.
   */
  picked?: string | undefined;
  /**
   * The selection that the stage draws over its frame, whose label takes the
   * signal: an instance's, as Inspect draws it, an element's, or a whole
   * frame's. An instance's name tag takes the place of the instance's
   * highlight label, so that frame's highlight draws no label for it, while
   * every other frame keeps the label. A tab that keeps a selection without
   * drawing it, as Browse and Changes do with an instance, passes none, so
   * its highlight keeps every label.
   */
  selection?: DrawnSelection | undefined;
  /**
   * The active frame, by its id, which stays clear while every other frame
   * dims: by default the frame that holds the drawn `selection`, because a
   * selection makes its frame active. A tab that keeps a selection without
   * drawing it, or a press in a frame's page, names the frame. In Side by
   * side, both versions of the compared frame stay clear. Nothing dims in
   * the compact form, where every frame is active.
   */
  active?: string | undefined;
  /**
   * The frames that the compact frame picker lists, every frame by default,
   * in the shell's order: a screen's Mobile frames first.
   */
  pickable?: readonly CanvasFrameSpec[] | undefined;
  /**
   * What else lies over a frame, by the frame's id, such as the pointer or
   * the outline under it, above a drawn `selection`.
   */
  overlays?: Readonly<Record<string, ReactNode>> | undefined;
  /** The depicted view, whose regions the Highlight components switch reveals. */
  view?: DepictedView | undefined;
  /**
   * The compare mode of the Changes tab. In Side by side, the stage shows
   * the picked frame's two versions, and the compact frame picker picks
   * another frame's pair in place.
   */
  compare?: CompareMode | undefined;
  /**
   * A removed entry's quiet label after its status, such as `Showing
   * previous version`, in the section head and the compact entry bar.
   */
  previous?: ReactNode;
}

/**
 * A frame's part in the stage's active frame: active, dimmed while another
 * frame is active, or neither while no frame is active. Both versions of a
 * Side by side pair belong to the one compared frame.
 */
function activeState(
  frame: CanvasFrameSpec,
  active: string | undefined,
): FrameActiveState {
  if (active === undefined) return undefined;
  if (frame.id === active) return "active";
  return frame.side !== undefined && frame.id === `${active}-${frame.side}`
    ? "active"
    : "dimmed";
}

/**
 * The selected entry on the canvas: the section box with its head and its
 * frames at one zoom, and, for the compact form, the entry bar with the
 * title, the status, and the frame picker of a screen, or of a variant set
 * with a frame picked. A depicted view that the shell highlights shows its
 * highlight also where no switch is drawn, as in the compact form while the
 * panel sheet is closed. Below 60%, the frames draw no tags: the highlight
 * keeps its outlines and cutouts without its labels. While one frame is
 * active, every other frame dims. While a frame is late, the stage holds
 * one status for a screen reader.
 */
export function CanvasStage({
  active: named,
  compare,
  entry,
  fixed,
  frames,
  overlays = {},
  pan,
  pickable = frames,
  picked: pick,
  previous,
  selection,
  sheetPan,
  view,
  zoom,
}: CanvasStageProps) {
  const scheme = useRenderedAppearance();
  const panned = useSheetPan(selection, frames, view, sheetPan);
  const selected = selection === undefined ? undefined : drawnFrame(selection);
  const active = named ?? selected;
  const picked =
    pick ??
    selected ??
    (entry.kind === "screen" ? openingFrame(pickable, scheme) : undefined);
  const label =
    previous === undefined ? null : (
      <span className="cv-previous-label">{previous}</span>
    );
  const section = (
    <div className="cv-section" data-cv-kind={entry.kind}>
      <div className="cv-section-head">
        <span className="cv-title-tag">{entry.title}</span>
        <KindTag entry={entry} />
        <span className="cv-path-chip">{entry.path}</span>
        <EntryStatus entry={entry} name="section-status" />
        {label}
      </div>
      <div
        className="cv-frames"
        data-cv-chosen={compare === "side-by-side" ? picked : undefined}
        data-cv-compare={compare}
        data-cv-kind={entry.kind}
      >
        {frames.map((frame) => (
          <StageFrame
            active={activeState(frame, active)}
            entry={entry}
            frame={frame}
            frames={frames}
            key={frame.id}
            overlay={overlays[frame.id]}
            selection={frame.id === selected ? selection : undefined}
            zoom={zoom}
          />
        ))}
      </div>
    </div>
  );
  return (
    <>
      <div className="cv-entry-bar">
        <span className="cv-entry-title">
          <span className="cv-title-tag">{entry.title}</span>
          <KindTag entry={entry} />
          <EntryStatus entry={entry} name="entry-status" />
          {label}
        </span>
        {picked === undefined || entry.kind === "document" ? null : (
          <FramePicker
            frames={pickerFrames(pickable)}
            kind={entry.kind}
            picked={picked}
          />
        )}
      </div>
      <div
        className="cv-view"
        data-cv-fixed={fixed ? "" : undefined}
        data-cv-highlight={view?.highlight === "on" ? "on" : undefined}
        data-cv-pan={pan}
        data-cv-tags={stageTags(zoom)}
        {...panned}
      >
        {view === undefined ? (
          section
        ) : (
          <DepictedViewScope view={view}>{section}</DepictedViewScope>
        )}
        <LateStatus frames={frames} />
      </div>
    </>
  );
}
