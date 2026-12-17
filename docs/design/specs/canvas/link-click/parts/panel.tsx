import type { ArtboardViewport } from "../../../parts/artboards.js";
import { SUBJECTS } from "../../../parts/subjects.js";
import {
  PendingProps,
  PendingUsage,
  type PendingDetails,
} from "../../loading/parts/details.js";
import { detailsFrames } from "../../parts/changes_sketches.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { shownFrames } from "../../parts/inspect_layers.js";
import { ScreenInspect } from "../../parts/inspect_screen.js";
import { InspectVariants } from "../../parts/inspect_variants.js";
import { DETAILS_INSTANCES } from "../../parts/instance_records.js";
import { DETAILS_LAYERS } from "../../parts/layer_screens.js";

/** Details' four frames in the Frames filter, with Highlight components off. */
const DETAILS_FILTER = {
  viewports: true,
  mobile: true,
  desktop: true,
  light: true,
  dark: true,
  highlight: false,
} as const;

/**
 * Browse for Details while its route details load, or after their load
 * failed. The catalogue index gives the title, the Added status, the
 * Details rows, the variant, and the four frames, so they show at once. The
 * details carry the description and the related docs, so the head holds
 * their state in place of the description, and the Related docs row waits.
 * The view's usage comes with the details, so Highlight components waits
 * for the component preview, also once the frames show. After a failure,
 * Try again opens the artboard that shows the details loading again.
 */
export function PendingDetailsBrowse({ details }: { details: PendingDetails }) {
  const subject = SUBJECTS.details;
  return (
    <>
      <InspectHead
        description={subject.description}
        details={details}
        entry={CANVAS_ENTRIES.details}
        rows={<SubjectRows details={details} subject="details" />}
        source={subject.source}
      />
      <InspectVariants variants={[{ label: "Details", current: true }]} />
      <InspectFrames
        count={4}
        filter={{ ...DETAILS_FILTER, unavailable: "loading" }}
      />
    </>
  );
}

/**
 * Inspect for Details while its route details load, or after their load
 * failed, with nothing selected. The view's usage comes with the details,
 * so the Layers tree waits for the component preview, also after a failed
 * load. The tree's head names the shown frames of Details' stage. Under
 * the Selection hint, Props and Usage stand unfolded with the
 * shipped state of the details and no count, and the details open scrolled
 * to Props. After a failure, each Try again opens the artboard that shows
 * them loading again.
 */
export function PendingDetailsInspect({
  design,
  details,
  viewport,
}: {
  design: CanvasDestination;
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  return (
    <ScreenInspect
      design={design}
      frames={shownFrames(detailsFrames(), viewport)}
      initial="props"
      instances={DETAILS_INSTANCES}
      layers={DETAILS_LAYERS.nodes}
      open={["props", "usage"]}
      props={{ body: <PendingProps details={details} /> }}
      records="waiting"
      usage={<PendingUsage details={details} />}
    />
  );
}
