/**
 * The Browse tab of a screen's or a component's workspace, in the section
 * order of the inspector design: the head with its Details rows, the
 * comparison evidence of an entry without a Changes tab, Variants, and
 * Frames with the Highlight components switch.
 */

import type { ReactNode } from "react";

import type { FramesToggleName } from "@mokly/ui/frames-filter";
import {
  InspectPanel,
  InspectVariants,
  type InspectVariant,
} from "@mokly/ui/inspect-panel";

import {
  InspectFrames,
  type FramesHighlightControl,
  type FramesSectionModel,
} from "./inspect_frames.js";
import { useShellRoot } from "./root_context.js";

/** What the workspace's Browse tab shows. */
export interface WorkspaceBrowseModel {
  /** The comparison evidence of an entry without a Changes tab. */
  evidence?: ReactNode;
  frames: FramesSectionModel;
  /** The head with its Details rows. */
  head: ReactNode;
  highlight: FramesHighlightControl;
  onFrames(name: FramesToggleName, checked: boolean): void;
  variants: readonly InspectVariant[];
}

export function WorkspaceBrowse({
  model,
  shown,
}: {
  model: WorkspaceBrowseModel;
  shown: boolean;
}) {
  const variantsRef = useShellRoot()?.elements.variants;
  return (
    <InspectPanel>
      {model.head}
      {model.evidence}
      <InspectVariants sectionRef={variantsRef} variants={model.variants} />
      <InspectFrames
        browse={shown}
        highlight={model.highlight}
        model={model.frames}
        onToggle={model.onFrames}
      />
    </InspectPanel>
  );
}
