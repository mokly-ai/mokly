import { InstanceTree } from "../../../../../../../packages/ui/src/instance-tree/instance-tree.js";
import { ScreenControls } from "../../../components/controls/parts/screen_controls.js";
import { SUBJECTS } from "../../../parts/subjects.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import {
  InspectFold,
  InspectFrames,
  InspectHead,
  InspectSelection,
} from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { ScreenInspect } from "../../parts/inspect_screen.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { InspectVariants } from "../../parts/inspect_variants.js";
import { WELCOME_INSTANCES } from "../../parts/instance_records.js";

import { PendingProps, PendingUsage, type PendingDetails } from "./details.js";
import { WELCOME_UNCLASSIFIED, WELCOME_VARIANTS } from "./welcome.js";

/** What the Components section says while the view's records load. */
const WAITING = "Waiting for the component preview.";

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
 * The Action's own example and its saved variants in Inspect's list, as the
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
 * Inspect for Welcome while its stage waits for the entry's detail, or after
 * that detail failed. The catalogue index gives the title, the status, the
 * Details rows, the variants, and the frames, so they show at once. The
 * detail carries the description, the rationale, and the related docs, so
 * the head holds its state in place of the description, and the rationale
 * and the Related docs row wait for it, as Props and Usage do. Once it
 * failed, the head, Props, and Usage each say so, and each Try again loads
 * the detail again, as the stage's does: it opens the loading stage. The
 * view's usage comes with the detail and no frame mounts without it, so
 * Components and Highlight components wait for the component preview in
 * both states, as the shell's do, and a failed detail never shows the empty
 * view's copy.
 */
export function StageStateInspect({ details }: { details: PendingDetails }) {
  const subject = SUBJECTS.welcome;
  return (
    <>
      <InspectHead
        description={subject.description}
        details={details}
        entry={CANVAS_ENTRIES.welcome}
        rows={<SubjectRows details={details} subject="welcome" />}
        source={subject.source}
      />
      <InspectVariants variants={WELCOME_VARIANTS} />
      <InspectFrames
        count={4}
        filter={{ ...WELCOME_FILTER, unavailable: "loading" }}
      />
      <InspectSelection />
      <InspectFold name="props" title="Props">
        <PendingProps details={details} />
      </InspectFold>
      <InspectFold name="usage" title="Usage">
        <PendingUsage details={details} />
      </InspectFold>
      <InspectFold name="components" title="Components">
        <InstanceTree
          usage={{ status: "waiting", text: WAITING }}
          viewport="desktop"
          viewports={[]}
        />
      </InspectFold>
    </>
  );
}

/**
 * Inspect for the Action, opened as its variant set, while its stage waits
 * for the entry's detail, or after that detail failed. As for a screen, the
 * catalogue index gives the head's title and Details rows, the variants, and
 * the eight frames, and the head holds the detail's state in place of the
 * description. No frame is selected, so the Selection section asks for one.
 * Props and Usage wait for the detail, and once it failed, the head, Props,
 * and Usage each offer Try again, which opens the loading stage. No frame
 * mounts, so Highlight components waits for the component preview. A leaf
 * component has no nested components.
 */
export function ActionStageStateInspect({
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
      <InspectSelection />
      <InspectFold name="props" title="Props">
        <PendingProps details={details} />
      </InspectFold>
      <InspectFold name="usage" title="Usage">
        <PendingUsage details={details} />
      </InspectFold>
    </>
  );
}

/**
 * Inspect for Welcome while the catalogue holds no comparison result: the
 * same sections as on the canonical branch, under a head that names no
 * change status.
 */
export function UnclassifiedWelcomeInspect() {
  return (
    <ScreenInspect
      entry={WELCOME_UNCLASSIFIED}
      instances={WELCOME_INSTANCES}
      props={{ count: 1, body: <ScreenControls /> }}
      subject="welcome"
      variants={WELCOME_VARIANTS}
    />
  );
}
