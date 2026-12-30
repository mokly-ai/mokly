import { optional, useDesignInstance } from "../../../library/composition.js";
import { framesFilter } from "../../../library/inspector/frames-filter.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { InspectHead, InspectSection } from "../../parts/inspect.js";

import { UseCaseChanges } from "./changes.js";
import { showsFrame, TOUR_STEPS, type StepFrames } from "./steps.js";

/**
 * Browse for the Example tour: its head with its description, path and
 * source, its Changes section, and the Frames section, whose filter
 * shows each viewport and scheme of every step, with Highlight components available, because both
 * step screens render registered components. A use case has no selection,
 * props, or usage of its own, so its panel has no Inspect tab. Until the
 * route's details arrive, the head holds their state in place of the
 * description, the Changes section waits for them, and no step frame mounts,
 * so Highlight components waits for the component preview.
 */
export function UseCaseBrowse({
  chosen,
  details,
}: {
  chosen: StepFrames;
  /** The route's details while they load or failed; they arrived by default. */
  details?: PendingDetails | undefined;
}) {
  // Until the route's details arrive, the switch waits for the preview.
  const waiting: "loading" | undefined =
    details === undefined ? undefined : "loading";
  const count = TOUR_STEPS.flatMap((step) => step.frames()).filter((frame) =>
    showsFrame(chosen, frame),
  ).length;
  return (
    <>
      <InspectHead
        description="An ordered journey that reuses both canonical screens."
        details={details}
        entry={CANVAS_ENTRIES.tour}
        source="specs/catalogue.tsx"
      />
      {details === undefined ? <UseCaseChanges /> : null}
      <InspectSection count={count} title="Frames">
        <framesFilter.Component
          moklyInstance={useDesignInstance("frames")}
          viewports
          mobile={chosen.viewports.includes("mobile")}
          desktop={chosen.viewports.includes("desktop")}
          light={chosen.schemes.includes("light")}
          dark={chosen.schemes.includes("dark")}
          highlight={false}
          {...optional("unavailable", waiting)}
        />
      </InspectSection>
    </>
  );
}
