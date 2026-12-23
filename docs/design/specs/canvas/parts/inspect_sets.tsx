import type { FramesFilterProps } from "../../library/inspector/frames-filter.js";
import { MetaRow } from "../../parts/metadata_row.js";
import { TagChips } from "../../parts/tag_filter.js";
import type { PendingDetails } from "../loading/parts/details.js";

import {
  COMPONENT_IDENTITIES,
  type ComponentIdentity,
} from "./component_identity.js";
import { CANVAS_PAGES } from "./destinations.js";
import { CANVAS_ENTRIES, type CanvasEntry } from "./entries.js";
import { InspectFrames, InspectHead } from "./inspect.js";
import { ActionUsedBy, ToolbarUsedBy } from "./inspect_used_by.js";
import { InspectVariants } from "./inspect_variants.js";
import {
  CHOSEN_PAIRS,
  type CatalogueBuild,
  type ChosenActionVariant,
} from "./tab_pairs.js";

/**
 * A variant set's Frames filter: its frames are its saved variants in each
 * scheme, so it has no viewport toggles.
 */
export const SET_FILTER = {
  viewports: false,
  mobile: true,
  desktop: true,
  light: true,
  dark: true,
  highlight: false,
} as const satisfies FramesFilterProps;

/**
 * The head of a component's Browse, as its definition declares it: its
 * description, its source, its schemes, and its tags where it has any.
 * Until the route's details arrive, the description's place holds their
 * state.
 */
export function ComponentHead({
  component,
  details,
  entry,
}: {
  component: ComponentIdentity;
  /** The route's details while they load or failed; they arrived by default. */
  details?: PendingDetails | undefined;
  entry: CanvasEntry;
}) {
  return (
    <InspectHead
      description={component.description}
      details={details}
      entry={entry}
      rows={
        <>
          <MetaRow name="schemes" label="Schemes">
            light, dark
          </MetaRow>
          {component.tags.length > 0 ? (
            <MetaRow name="tags" label="Tags">
              <TagChips tags={component.tags} />
            </MetaRow>
          ) : null}
        </>
      }
      source={component.source}
    />
  );
}

/**
 * Browse for the Action, a leaf component, which opens as its variant set:
 * its own example's row, then its saved variants', eight frames in all. The
 * Variants list names the own example first, as the set does; no artboard
 * shows it chosen, so it is a picture. A variant in the list opens its own
 * page, which selects its Light frame, and on a phone its frame of the
 * appearance's scheme, and Browse checks it: Default and Disabled open the
 * set of the same build with that variant chosen, so a static build's rows
 * open only states of a static build. No artboard shows Secondary chosen,
 * so it is a picture. A leaf renders no registered component, so Highlight
 * components is unavailable. Used by lists the Action's consumers.
 */
export function ActionBrowse({
  build = "serve",
  chosen,
}: {
  /** The build that depicts the set, whose states the Variants rows open. */
  build?: CatalogueBuild | undefined;
  /** The saved variant whose frame choosing it selected. */
  chosen?: ChosenActionVariant | undefined;
}) {
  const pairs = CHOSEN_PAIRS[build];
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        entry={CANVAS_ENTRIES.action}
      />
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title },
          {
            label: "Default",
            current: chosen === "default",
            to: pairs.default.browse,
          },
          {
            label: "Disabled",
            current: chosen === "disabled",
            to: pairs.disabled.browse,
          },
          { label: "Secondary" },
        ]}
      />
      <InspectFrames
        count={8}
        filter={{ ...SET_FILTER, unavailable: "empty" }}
      />
      <ActionUsedBy />
    </>
  );
}

/**
 * Browse for the Toolbar, a composed component, which opens as its variant
 * set: its own example's row, then Default's, its one saved variant, four
 * frames in all. The Variants list names the Toolbar itself first, as the
 * set does. A selection kept on the Toolbar · Light frame, the set's first
 * frame, checks the Toolbar itself. Default opens the set with Default
 * chosen, where Browse checks it. No artboard shows the own example chosen
 * from the list, so it is a picture. The Toolbar renders two registered
 * Actions, so Highlight components is available. Used by lists the Toolbar's
 * consumers.
 */
export function ToolbarBrowse({
  chosen,
}: {
  /**
   * The row whose frame holds the selection: Default once chosen, or the
   * own example while a selection is kept on its frame.
   */
  chosen?: "default" | "own" | undefined;
}) {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.toolbar}
        entry={CANVAS_ENTRIES.toolbar}
      />
      <InspectVariants
        variants={[
          {
            label: COMPONENT_IDENTITIES.toolbar.title,
            current: chosen === "own",
          },
          {
            label: "Default",
            current: chosen === "default",
            to: CANVAS_PAGES.browseVariant,
          },
        ]}
      />
      <InspectFrames count={4} filter={SET_FILTER} />
      <ToolbarUsedBy />
    </>
  );
}
