import { SUBJECTS } from "../../../parts/subjects.js";
import { ScreenBrowse } from "../../parts/browse_screen.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import {
  InspectFrames,
  InspectHead,
  InspectRationale,
} from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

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
 * Browse for Welcome while its stage waits for the entry's detail, or after
 * that detail failed. The catalogue index gives the head, the rationale, the
 * variants, and the frames, so they show at once. The view's usage comes
 * with the detail and no frame mounts without it, so Highlight components
 * waits for the component preview in both states, as the shell's does.
 */
export function StageStateBrowse() {
  const subject = SUBJECTS.welcome;
  return (
    <>
      <InspectHead
        description={subject.description}
        entry={CANVAS_ENTRIES.welcome}
        rows={<SubjectRows subject="welcome" />}
        source={subject.source}
      />
      <InspectRationale noun="screen" text={subject.rationale} />
      <InspectVariants variants={WELCOME_VARIANTS} />
      <InspectFrames
        count={4}
        filter={{ ...WELCOME_FILTER, unavailable: "loading" }}
      />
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
