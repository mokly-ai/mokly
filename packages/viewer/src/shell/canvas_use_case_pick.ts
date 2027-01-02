/**
 * The compact layout's pick of a use case's step frame. The canvas shows one
 * step frame at a time, the first step's when the use case opens, and the
 * entry bar's frame picker lists every step frame by its name, such as
 * `1 · Welcome`, or `1 · Welcome · Mobile · Light` while the steps show
 * several views. A pick belongs to its use case and ends when the reader leaves
 * it, so another use case, or the same one on its next visit, opens on its
 * first step again. A pick whose view the Frames filter turns off
 * moves to the first shown view of the same step, and stays there while the
 * filter shows that view.
 */

import type { EntryBarPicker } from "@mokly/ui/entry-bar";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";

import { frameChoices, screenRank } from "./canvas_compact.js";
import { useCanvasLayout } from "./canvas_layout.js";
import {
  useCaseFrames,
  type UseCaseFramePlan,
} from "./canvas_use_case_frames.js";
import type { Catalogue } from "./catalogue.js";
import { useOwnedState } from "./entry_owner.js";
import type { FramesChoice } from "./frames_filter.js";

/** The step frame that the compact canvas shows, and the entry bar's picker. */
export interface UseCasePick {
  /** Pick a step frame, also one that the filter is about to show. */
  pick(frame: UseCaseFramePlan): void;
  /** The key of the step frame that the canvas shows alone. */
  picked: string;
  picker: EntryBarPicker;
}

/**
 * The compact layout's pick of the routed use case's step frame; none in the
 * wide layout, for another entry, or for a use case without a step frame.
 */
export function useUseCasePick(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry | undefined,
  choice: FramesChoice,
): UseCasePick | undefined {
  const wide = useCanvasLayout();
  const [pick, setPick] = useOwnedState<
    { key: string; step: number } | undefined
  >(entry?.kind === "use-case" ? entry.path : undefined, undefined);
  if (wide || entry?.kind !== "use-case") return undefined;
  const frames = useCaseFrames(catalogue.publicModel.screens, entry, choice)
    .filter(({ hidden }) => !hidden)
    .sort(
      (one, other) =>
        one.step.index - other.step.index ||
        screenRank(one) - screenRank(other),
    );
  const first = frames[0];
  if (!first) return undefined;
  const shown =
    frames.find(({ key }) => key === pick?.key) ??
    frames.find(({ step }) => step.index === pick?.step) ??
    first;
  const picked = shown.key;
  const pickFrame = ({ key, step }: UseCaseFramePlan) =>
    setPick({ key, step: step.index });
  // The shown frame is the pick, so a view that comes back does not take over.
  if (pick?.key !== picked) pickFrame(shown);
  return {
    pick: pickFrame,
    picked,
    picker: {
      frames: frameChoices(frames),
      onChange: (key) => {
        const frame = frames.find((candidate) => candidate.key === key);
        if (frame) pickFrame(frame);
      },
      value: picked,
    },
  };
}
