import { useDesignInstance } from "../../../library/composition.js";
import { framesFilter } from "../../../library/inspector/frames-filter.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { InspectHead, InspectSection } from "../../parts/inspect.js";

import { TOUR_STEPS, type StepFrames } from "./steps.js";

/**
 * Browse for the Example tour: its head with its description, path and
 * source, and the Frames section, whose filter chooses one viewport and one
 * scheme for every step, with Highlight components available, because both
 * step screens render registered components. A use case has no selection,
 * props, or usage of its own, so its panel has no Inspect tab. Its
 * comparisons stay on its steps' screens, so its Changes tab offers no
 * compare mode.
 */
export function UseCaseBrowse({
  chosen,
  initial,
}: {
  chosen: StepFrames;
  /** The panel opens scrolled to the Frames section. */
  initial?: boolean | undefined;
}) {
  return (
    <>
      <InspectHead
        description="An ordered journey that reuses both canonical screens."
        entry={CANVAS_ENTRIES.tour}
        source="specs/catalogue.tsx"
      />
      <InspectSection
        count={TOUR_STEPS.length}
        initial={initial}
        title="Frames"
      >
        <framesFilter.Component
          moklyInstance={useDesignInstance("frames")}
          viewports
          mobile={chosen.viewport === "mobile"}
          desktop={chosen.viewport === "desktop"}
          light={chosen.scheme === "light"}
          dark={chosen.scheme === "dark"}
          single
          highlight={false}
        />
      </InspectSection>
    </>
  );
}
