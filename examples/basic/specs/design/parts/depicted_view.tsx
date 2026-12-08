import { createContext, useContext, type ReactNode } from "react";

import type { HighlightBox } from "../../../../../packages/ui/src/highlight-mask/highlight-mask.js";
import type { FramesFilterProps } from "../library/inspector/frames-filter.js";

import type { ArtboardViewport } from "./artboards.js";
import type { DesignDestination } from "./destinations.js";

/**
 * One highlighted instance of a depicted preview: its box in the depicted
 * document, which the preview draws it in and the mask cuts out, and the
 * shell's label of it, the component's title and the instance's id.
 */
export interface HighlightRegion {
  box: HighlightBox;
  label: string;
}

/** The regions of one viewport's preview: at least one. */
export type PreviewRegions = readonly [HighlightRegion, ...HighlightRegion[]];

/** The regions of a depicted view's preview in each viewport. */
export type ViewRegions = Readonly<Record<ArtboardViewport, PreviewRegions>>;

/** Why the shell disables Highlight components for a view. */
export type HighlightReason = NonNullable<FramesFilterProps["unavailable"]>;

/**
 * The record of one depicted view: the Highlight components state that the
 * shell shows for it and, where the shell can highlight the view, the regions
 * that its preview highlights in each viewport. A view that the shell can
 * highlight always has regions.
 */
export type DepictedView =
  | {
      /** `on` depicts the shell while it highlights the view. */
      highlight: "available" | "on";
      regions: ViewRegions;
    }
  | {
      /**
       * Why the shell does not highlight the view. `comparison` is a compare
       * mode, which shows in Changes alone, so no Frames filter says why.
       */
      highlight: HighlightReason | "comparison";
    };

const View = createContext<DepictedView | undefined>(undefined);

/**
 * Holds the record of the view that a stage depicts, which the highlight
 * layer over each of its previews reads.
 */
export function DepictedViewScope({
  children,
  view,
}: {
  children?: ReactNode;
  view: DepictedView;
}) {
  return <View value={view}>{children}</View>;
}

/**
 * The regions that one viewport's preview of the depicted view highlights:
 * none outside a depicted view's scope, or where the shell cannot highlight
 * the view.
 */
export function useHighlightRegions(
  viewport: ArtboardViewport,
): readonly HighlightRegion[] {
  const view = useContext(View);
  return view !== undefined && "regions" in view ? view.regions[viewport] : [];
}

/** The artboards that the highlight labels of one frame open, by label. */
export type LabelTargets = ReadonlyMap<string, DesignDestination>;

/** What a stage frame tells the highlight labels over its sketch. */
export interface FrameLabelsState {
  /** The artboards that the labels open. */
  targets: LabelTargets;
  /**
   * The label of the instance whose selection the frame draws. The
   * selection's name tag takes that label's place, so the highlight draws no
   * label for it. A selection that a tab keeps without drawing it names
   * none.
   */
  selected?: string | undefined;
}

const FrameLabels = createContext<FrameLabelsState>({ targets: new Map() });

/**
 * Holds what the highlight labels of one stage frame read: the artboards
 * that they open, each label whose instance has an artboard of its selection
 * in that frame's view, and the label of the instance whose selection the
 * frame draws, if any.
 */
export function FrameLabelsScope({
  children,
  selected,
  targets,
}: {
  children?: ReactNode;
  selected?: string | undefined;
  targets: LabelTargets;
}) {
  return <FrameLabels value={{ selected, targets }}>{children}</FrameLabels>;
}

/**
 * What the stage frame tells its highlight labels. Outside a stage frame,
 * such as in a library sample or a use case's step frame, the labels open
 * nothing, and no selection takes a label's place.
 */
export function useFrameLabels(): FrameLabelsState {
  return useContext(FrameLabels);
}
