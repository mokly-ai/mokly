import { paletteTabPaths } from "../../../fixtures/command-palette";
import { Action } from "../page-parts";

import {
  Pill,
  PillChevron,
  PillGlyph,
  pillName,
  PillReference,
  PillState,
  PillThread,
} from "./pill";
import type { PillMeta, ReferenceKind } from "./pill";
import { compactLabel } from "./published-bar";
import type { SlotBar } from "./published-bar";

/** The palette's Threads tab, which every publication pill opens. */
export const threadsTabPath = paletteTabPaths.threads;

/**
 * The publication pill of one bar composition, which the fallback and the
 * published drawings share: one quiet registered Button that draws the
 * reference and what the stage shows of it as its own content, so a press
 * anywhere on the pill opens the palette's Threads tab. The full pill draws the
 * reference's glyph, the whole reference, the short SHA of the commit that the
 * stage shows and the chevron; the compact pill draws the glyph, the
 * reference's compact name and the chevron. Neither names a state. In both,
 * the Button is named by the whole reference and the short SHA, and the
 * pill's frame gives the same words as its tooltip. A glyph is drawn only once a branch or pull request names the
 * reference. A desktop drawing draws one pill for each composition, so each
 * keeps its own instance key.
 */
export function ReferenceTrigger({
  bar,
  kind,
  reference,
  meta,
  thread,
  to,
}: {
  bar: SlotBar;
  kind?: ReferenceKind;
  /** The branch, or the pull request's number and title. */
  reference: string;
  /** What the pill says about the commit the stage shows. */
  meta: PillMeta;
  /** The title of the thread that the reference belongs to. */
  thread?: string;
  /** The catalogue entry the pill opens. A published slot opens none. */
  to?: string;
}) {
  const name =
    (thread === undefined ? "" : thread + ", ") + pillName(reference, meta);
  return (
    <Pill part={bar.part} title={name}>
      <Action
        instance={
          bar.compact ? "viewer-publication-compact" : "viewer-publication"
        }
        label={name}
        tone="quiet"
        size="sm"
        block
        to={to}
        content={
          <span className="fo-canvas-pill-content">
            {thread === undefined ? (
              <>
                {kind && <PillGlyph kind={kind} />}
                <PillReference
                  reference={bar.compact ? compactLabel(reference) : reference}
                  kind={kind}
                />
                {bar.compact ? <PillChevron /> : <PillState meta={meta} />}
              </>
            ) : (
              <>
                <PillThread
                  title={thread}
                  {...(bar.compact ? {} : { reference })}
                />
                <PillChevron />
              </>
            )}
          </span>
        }
      />
    </Pill>
  );
}
