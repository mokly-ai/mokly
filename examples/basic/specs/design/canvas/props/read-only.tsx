import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../parts/component_nav_data.js";
import { DETAILS_VIEW, detailsFrames } from "../parts/changes_sketches.js";
import { ACTION_SAVED } from "../parts/component_props.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { DetailsInspect } from "../parts/inspect_details.js";
import { shownFrames } from "../parts/inspect_layers.js";
import { ActionBrowse } from "../parts/inspect_sets.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, SET_FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";
import { CHOSEN_PAIRS } from "../parts/tab_pairs.js";

import { PROPS_PAGES as P } from "./parts/destinations.js";
import { PUBLISHED_COUNT, PublishedProps } from "./parts/forms.js";
import {
  ChosenVariantInspect,
  VARIANT_TITLES,
  type ChosenVariant,
} from "./parts/inspect.js";
import { propsDesignMetadata, propsState } from "./parts/metadata.js";
import { ChosenVariantArtboard } from "./parts/stage.js";

/** The artboards of each variant chosen in a static build, on each tab. */
const PUBLISHED = CHOSEN_PAIRS.published;

/**
 * The Action's variant set in a static build, with a saved variant chosen:
 * Inspect's Props lists the variant's saved props read-only.
 */
function Published({
  chosen,
  viewport,
}: {
  chosen: ChosenVariant;
  viewport: ArtboardViewport;
}) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, chosen, viewport);
  return (
    <ChosenVariantArtboard
      design={PUBLISHED[chosen].inspect}
      frame={frame}
      frames={frames}
      panel={
        <ChosenVariantInspect
          chosen={chosen}
          frame={frame}
          props={{
            count: PUBLISHED_COUNT,
            body: (
              <PublishedProps
                title={VARIANT_TITLES[chosen]}
                values={ACTION_SAVED[chosen]}
              />
            ),
          }}
        />
      }
      viewport={viewport}
    />
  );
}

/**
 * The Action's variant set in a static build on Browse, with a saved
 * variant chosen: its Light frame is selected, and on a phone its frame of
 * the appearance's scheme, under the open Browse sheet. Variants and the
 * Inspect tab open only states of a static build, so no link reaches an
 * editable form.
 */
function PublishedBrowse({
  chosen,
  viewport,
}: {
  chosen: ChosenVariant;
  viewport: ArtboardViewport;
}) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, chosen, viewport);
  return (
    <VariantSetArtboard
      catalogue={{ filter: "all", activeKey: COMPONENT_NAVIGATION.action.id }}
      design={PUBLISHED[chosen].browse}
      entry={CANVAS_ENTRIES.action}
      fit={SET_FITS.action}
      frames={frames}
      panel={<ActionBrowse build="published" chosen={chosen} />}
      selection={{ frame }}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Details, which declares no props, with Inspect's Props section unfolded
 * below the Layers tree of the shown frame: it says that the entry renders
 * without props. On a phone, the Inspect sheet holds the tree and the
 * unfolded section.
 */
function NoProps({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.details;
  const frames = detailsFrames();
  const shown = shownFrames(frames, viewport);
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "details" }}
      compactZoom={FITS.phone}
      design={P.propsNoProps}
      entry={entry}
      panel={<DetailsInspect frames={shown} initial="props" open={["props"]} />}
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={DETAILS_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const canvasPropsReadOnlyScreen = defineScreen({
  ...propsDesignMetadata,
  description:
    "A static build shows saved props without fields: Props lists Default's saved props read-only and says where to edit them.",
  ...artboardStates(
    {
      state: "published",
      title: "Static build",
      desktop: <Published chosen="default" viewport="desktop" />,
      mobile: <Published chosen="default" viewport="mobile" />,
    },
    [
      propsState(
        "disabled",
        "Static build, Disabled chosen",
        "Disabled chosen in a static build: its saved props stay read-only, and its unset hint reads Not set.",
        (viewport) => <Published chosen="disabled" viewport={viewport} />,
      ),
      propsState(
        "browse",
        "Static build on Browse",
        "Default chosen in a static build, on Browse: its frame stays selected, and Variants checks Default. Variants and the Inspect tab open only the static build's states, so a reader who switches variants never reaches an editable form. On a phone, the Browse sheet is open.",
        (viewport) => <PublishedBrowse chosen="default" viewport={viewport} />,
      ),
      propsState(
        "disabled-browse",
        "Static build on Browse, Disabled chosen",
        "Disabled chosen in a static build, on Browse: its frame stays selected, Variants checks Disabled, and the Inspect tab opens its read-only props. On a phone, the Browse sheet is open.",
        (viewport) => <PublishedBrowse chosen="disabled" viewport={viewport} />,
      ),
      propsState(
        "no-props",
        "Screen without props",
        "Details declares no props, so its Props section says that it renders without props instead of showing fields. On a phone, the Inspect sheet holds the unfolded section.",
        (viewport) => <NoProps viewport={viewport} />,
      ),
    ],
  ),
  slug: "read-only",
  rationale:
    "Saved props stay readable where they cannot be edited, so a reader still compares variants in a static build; the one secondary line says where editing works.",
  title: "Read-only props",
});
