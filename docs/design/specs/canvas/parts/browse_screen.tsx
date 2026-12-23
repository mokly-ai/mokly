import type { FramesFilterProps } from "../../library/inspector/frames-filter.js";
import { SUBJECTS, type ScreenSubject } from "../../parts/subjects.js";
import type { CatalogueTag } from "../../parts/tags.js";

import type { CanvasEntry } from "./entries.js";
import { InspectFrames, InspectHead } from "./inspect.js";
import { SubjectRows } from "./inspect_entries.js";
import { TourUsedBy } from "./inspect_used_by.js";
import { InspectVariants, type InspectVariant } from "./inspect_variants.js";

/** The frames that Browse counts, and the Frames filter's state. */
interface BrowseFramesState {
  count: number;
  filter: FramesFilterProps;
}

/** The four frames of a screen in both schemes, as the Frames filter shows them. */
const ALL_FRAMES = {
  count: 4,
  filter: {
    viewports: true,
    mobile: true,
    desktop: true,
    light: true,
    dark: true,
    highlight: false,
  },
} as const satisfies BrowseFramesState;

/** The state of a screen's Browse that an artboard depicts. */
export interface ScreenBrowseState {
  /** The panel opens scrolled to the Frames section. */
  initial?: "frames" | undefined;
  /** The Frames section: the shown frames, and the filter's state. */
  frames?: BrowseFramesState | undefined;
  /** The tag that the search field enters, whose chip the Tags row marks. */
  activeTag?: CatalogueTag | undefined;
}

/** What a screen's Browse shows of the screen itself. */
interface ScreenBrowseSubject {
  entry: CanvasEntry;
  subject: ScreenSubject;
  variants: readonly InspectVariant[];
}

/**
 * Browse for a depicted screen: its head with its Details rows, its
 * variants, its frames with Highlight components, and the use case that
 * shows it, if any.
 */
export function ScreenBrowse({
  activeTag,
  entry,
  frames = ALL_FRAMES,
  initial,
  subject: id,
  variants,
}: ScreenBrowseState & ScreenBrowseSubject) {
  const subject = SUBJECTS[id];
  return (
    <>
      <InspectHead
        description={subject.description}
        entry={entry}
        rows={<SubjectRows activeTag={activeTag} subject={id} />}
        source={subject.source}
      />
      <InspectVariants variants={variants} />
      <InspectFrames
        count={frames.count}
        filter={frames.filter}
        initial={initial === "frames"}
      />
      {subject.tour ? <TourUsedBy /> : null}
    </>
  );
}
