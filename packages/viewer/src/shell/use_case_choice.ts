/**
 * A use case's own Frames choice: the viewports and the schemes whose frames
 * every step shows. The use case opens on Desktop and Light at and above the
 * layout breakpoint, and on Mobile and Light in the compact layout. A choice
 * in its Frames filter applies to that use case alone, so another use case,
 * or the same one in the other layout, opens on its opening choice again.
 * The screens' filter neither reads nor changes it.
 */

import { useState } from "react";

import type { FramesToggleName } from "@mokly/ui/frames-filter";

import { openingUseCaseChoice } from "./canvas_use_case_frames.js";
import { toggledFrames, type FramesChoice } from "./frames_filter.js";

/** The routed use case's choice, and how its filter changes it. */
export function useUseCaseChoice(
  path: string | undefined,
  wide: boolean,
): [FramesChoice, (name: FramesToggleName, checked: boolean) => void] {
  const owner = `${path ?? ""}:${wide}`;
  const [stored, setStored] = useState<{
    choice: FramesChoice;
    owner: string;
  }>();
  const choiceOf = (state: typeof stored) =>
    state?.owner === owner ? state.choice : openingUseCaseChoice(wide);
  return [
    choiceOf(stored),
    // One key press can change two toggles, so each change reads the last.
    (name, checked) =>
      setStored((state) => ({
        choice: toggledFrames(choiceOf(state), name, checked),
        owner,
      })),
  ];
}
