import { SUBJECTS } from "../../../parts/subjects.js";
import { ScreenBrowse } from "../../parts/browse_screen.js";
import { EntryChanges, EntryModes } from "../../parts/changes.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import { WELCOME_MODES } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { TourUsedBy } from "../../parts/inspect_used_by.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { PendingUsedBy, type PendingDetails } from "./details.js";
import { WELCOME_UNCLASSIFIED, WELCOME_VARIANTS } from "./welcome.js";

/** Welcome's four frames in the Frames filter, with Highlight components off. */
const WELCOME_FILTER = {
  viewports: true,
  mobile: true,
  desktop: true,
  light: true,
  dark: true,
  highlight: false,
} as const;

/**
 * The Action's own example and its saved variants in Browse's list, as the
 * catalogue index names them. While its details load or failed, no artboard
 * shows a variant chosen, so each is a picture, and nothing is checked.
 */
const ACTION_VARIANTS = [
  { label: COMPONENT_IDENTITIES.action.title },
  { label: "Default" },
  { label: "Disabled" },
  { label: "Secondary" },
] as const;

/**
 * Browse for Welcome while its stage waits for the entry's detail, or after
 * that detail failed. The catalogue index gives the title, the status, the
 * Details rows, the variants, the frames, and the use case that shows
 * Welcome, so they show at once. The detail carries the description. The head
 * shows the detail's status in place of the description. The index also names
 * the views that compare, so the Changes section offers the compare modes, and
 * its comparison details wait for the detail. After a failure, Try again opens
 * the loading stage. The view's usage comes with the detail and no frame
 * mounts without it, so Highlight components waits for the component preview
 * in both states, as the shell's does.
 */
export function StageStateBrowse({ details }: { details: PendingDetails }) {
  const subject = SUBJECTS.welcome;
  return (
    <>
      <InspectHead
        description={subject.description}
        details={details}
        entry={CANVAS_ENTRIES.welcome}
        rows={<SubjectRows subject="welcome" />}
        source={subject.source}
      />
      <EntryChanges
        details={null}
        modes={<EntryModes mode="current" destinations={WELCOME_MODES} />}
      />
      <InspectVariants variants={WELCOME_VARIANTS} />
      <InspectFrames
        count={4}
        filter={{ ...WELCOME_FILTER, unavailable: "loading" }}
      />
      <TourUsedBy />
    </>
  );
}

/**
 * Browse for the Action, opened as its variant set, while its stage waits
 * for the entry's detail, or after that detail failed. As for a screen, the
 * catalogue index gives the head's title and Details rows, the variants, and
 * the eight frames, and the head holds the detail's state in place of the
 * description. Once it failed, the head's Try again opens the loading stage.
 * No frame mounts, so Highlight components waits for the component preview.
 * Used by waits for the detail too, which holds the Action's consumers.
 */
export function ActionStageStateBrowse({
  details,
}: {
  details: PendingDetails;
}) {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        details={details}
        entry={CANVAS_ENTRIES.action}
      />
      <InspectVariants variants={ACTION_VARIANTS} />
      <InspectFrames
        count={8}
        filter={{ ...SET_FILTER, unavailable: "loading" }}
      />
      <PendingUsedBy details={details} />
    </>
  );
}

/**
 * Browse for Welcome while the catalogue holds no comparison result: the
 * same sections as on the canonical branch, under a head that names no
 * change status.
 */
export function UnclassifiedWelcomeBrowse() {
  return (
    <ScreenBrowse
      entry={WELCOME_UNCLASSIFIED}
      subject="welcome"
      variants={WELCOME_VARIANTS}
    />
  );
}
