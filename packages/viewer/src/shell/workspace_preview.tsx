/**
 * The preview of a routed screen's or component's workspace: a removed
 * entry's previous version, or the stage in its comparison wrapper. The
 * wrapper stands around every live stage, also in a catalogue without
 * comparisons, where it shows nothing and takes no focus, so a switch
 * between two screens keeps the stage and its frames in one place of the
 * tree. A browser loads an `<iframe>` that moves in the document again.
 * The stage below reads the owner of the entry's state.
 */

import type { ReactNode, RefObject } from "react";

import { ComparisonCanvas } from "./comparison_canvas.js";
import { EntryOwnerContext } from "./entry_owner.js";
import { FrameStageContext } from "./frame_layout_context.js";
import { RemovedPreviewStage, type RemovedPreviewData } from "./previews.js";
import type { WorkspaceComparison } from "./workspace_comparison.js";

export function WorkspacePreview({
  compare,
  onShown,
  owner,
  preview,
  previewRef,
  shown,
  stage,
}: {
  compare: WorkspaceComparison["canvas"];
  /** Hears whose previous version a removed entry's preview shows. */
  onShown(path: string | undefined): void;
  /** The owner of the entry's state, under `entry_owner.ts`. */
  owner: string;
  /** A removed entry's previous version, which shows in place of the stage. */
  preview: RemovedPreviewData | undefined;
  previewRef: RefObject<HTMLDivElement | null>;
  /** Whether the canvas shows the compare mode: only while Changes shows. */
  shown: boolean;
  stage: ReactNode;
}) {
  return (
    <FrameStageContext value={previewRef}>
      <EntryOwnerContext value={owner}>
        {preview ? (
          <RemovedPreviewStage data={preview} onShown={onShown} />
        ) : (
          <ComparisonCanvas {...compare} shown={shown}>
            {stage}
          </ComparisonCanvas>
        )}
      </EntryOwnerContext>
    </FrameStageContext>
  );
}
