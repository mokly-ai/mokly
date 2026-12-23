import type { ReactNode } from "react";

import { defineScreen, mockLink } from "@mokly/mokly";

import { CONTROLS_COPY } from "../../components/controls/parts/copy.js";
import {
  artboardStates,
  type ArtboardVariant,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { MiniEdits } from "../../parts/mini_views.js";
import type { ActionValues } from "../parts/component_props.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import {
  DETAILS_SAVED,
  DetailsControls,
  ToolbarControls,
} from "../parts/instance_controls.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { actionProps, type CanvasInstance } from "../parts/instances.js";
import { WELCOME_LAYERS } from "../parts/layer_screens.js";
import type { LayerNode } from "../parts/layers.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { ScreenSelection } from "../parts/selection_stage.js";
import { WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";

import {
  INSTANCE_PAGES as P,
  type InstanceDestination,
} from "./parts/destinations.js";

/** The label and the emphasis of Welcome's own Action, edited. */
const DETAILS_EDIT: ActionValues = { label: "Learn more", tone: "secondary" };

/** The title of Welcome's Toolbar, edited. */
const TOOLBAR_EDIT = "Quick actions";

/** Welcome's own Action, as its record names it with the edited props. */
const EDITED_DETAILS: CanvasInstance = {
  ...WELCOME_INSTANCES.details,
  props: actionProps(DETAILS_EDIT.label, DETAILS_EDIT.tone, "details"),
};

/** One state of the props of a component on Welcome. */
interface InstanceState {
  design: InstanceDestination;
  /** The components whose props the reader edited, by their rows. */
  edited?: readonly LayerNode[];
  /** The edited props that each frame of Welcome renders. */
  edits?: MiniEdits;
  /** The selected component. */
  instance: CanvasInstance;
  /** The body of Props. */
  props: ReactNode;
  /** The artboard with the same selection on Detail, if any. */
  otherTab?: typeof CANVAS_PAGES.selection;
}

/**
 * Welcome with one of its components selected on Mobile · Light, on the
 * Props tab, whose form edits the component in place. Each frame of Welcome
 * renders the edits, and Layers marks each edited component. On a phone, the
 * Inspect sheet is open.
 */
function InstanceArtboard({
  state,
  viewport,
}: {
  state: InstanceState;
  viewport: ArtboardViewport;
}) {
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "welcome" }}
      design={state.design}
      entry={CANVAS_ENTRIES.welcome}
      frames={welcomeFrames(state.edits)}
      instance={state.instance}
      panel={
        <WelcomeInspect
          design={state.design}
          edited={state.edited}
          initial
          instanceProps={state.props}
          otherTab={state.otherTab}
          selected={state.instance.id === "toolbar" ? "toolbar" : "details"}
          tab="props"
        />
      }
      sheet="panel"
      view={WELCOME_VIEW}
      viewport={viewport}
    />
  );
}

/** The Action's label and emphasis edited, and rendered on each frame. */
const EDITED: InstanceState = {
  design: P.instanceEdited,
  edited: [WELCOME_LAYERS.details],
  edits: { action: DETAILS_EDIT },
  instance: EDITED_DETAILS,
  props: (
    <DetailsControls
      edit={{ resetHref: mockLink(P.instanceReset) }}
      values={DETAILS_EDIT}
    />
  ),
};

/** The Toolbar's title edited too, with the Toolbar selected. */
const SEVERAL: InstanceState = {
  design: P.instancesEdited,
  edited: [WELCOME_LAYERS.details, WELCOME_LAYERS.toolbar],
  edits: { action: DETAILS_EDIT, toolbar: { title: TOOLBAR_EDIT } },
  instance: WELCOME_INSTANCES.toolbar,
  props: <ToolbarControls title={TOOLBAR_EDIT} />,
};

/** After Reset to details: the props of Welcome's source are back. */
const RESET: InstanceState = {
  design: P.instanceReset,
  instance: WELCOME_INSTANCES.details,
  otherTab: CANVAS_PAGES.selection,
  props: (
    <DetailsControls
      edit={{ restored: CONTROLS_COPY.restored }}
      values={DETAILS_SAVED}
    />
  ),
};

/** A saved state of the screen. */
function saved(
  state: InstanceState,
  slug: string,
  title: string,
  description: string,
): ArtboardVariant {
  return {
    colorSchemes: canvasDesignMetadata.colorSchemes,
    description,
    desktop: <InstanceArtboard state={state} viewport="desktop" />,
    mobile: <InstanceArtboard state={state} viewport="mobile" />,
    slug,
    title,
  };
}

export const canvasInstanceEditingScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Welcome's View details Action selected, with its label and its emphasis edited in place: Props marks each edited prop, with its own Undo, and counts them beside Reset to details. Each frame of Welcome renders the edits, and Layers marks the Action. The destination has no control, so it reads as code. Edits never change a source file. On a phone, the Inspect sheet is open.",
  ...artboardStates(
    {
      state: "edited",
      title: "Edited component",
      desktop: <InstanceArtboard state={EDITED} viewport="desktop" />,
      mobile: <InstanceArtboard state={EDITED} viewport="mobile" />,
    },
    [
      saved(
        SEVERAL,
        "several",
        "Two edited components",
        "The Toolbar's title edited after the Action: the frames render the edits of both, Layers marks both, and Props shows the Toolbar's own edit. Reset to toolbar restores the Toolbar alone.",
      ),
      saved(
        RESET,
        "reset",
        "Saved props restored",
        "After Reset to details: the props that Welcome's source gives the Action are back in the fields and on each frame, the status says so, and Layers marks no component.",
      ),
    ],
  ),
  slug: "editing",
  title: "Editing in place",
});
