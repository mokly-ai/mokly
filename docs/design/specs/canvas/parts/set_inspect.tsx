import { COMPONENT_IDENTITIES } from "./component_identity.js";
import { ActionDisabledControls } from "./component_props.js";
import { CANVAS_PAGES, type CanvasDestination } from "./destinations.js";
import type { CanvasFrameSpec } from "./frames.js";
import { InspectSelection } from "./inspect.js";
import {
  InspectBody,
  InspectLayers,
  layerAt,
  listedFrames,
} from "./inspect_layers.js";
import {
  InspectFrameSelected,
  InspectSelected,
  type FrameSubject,
} from "./inspect_selection.js";
import {
  TOOLBAR_INSTANCES,
  type ToolbarInstanceId,
} from "./instance_records.js";
import { ACTION_LAYERS, TOOLBAR_LAYERS } from "./layer_components.js";

/** The Action, which each frame of its set shows in a variant. */
export const ACTION_SUBJECT: FrameSubject = {
  ...COMPONENT_IDENTITIES.action,
  kind: "component",
};

/** The artboards that show a frame of the Action's set selected in Serve. */
const ACTION_FRAMES = {
  "default-light": CANVAS_PAGES.propsEditing,
  "disabled-light": CANVAS_PAGES.componentSetDisabledInspect,
} as const;

/**
 * Inspect for the Action, a leaf component, on its variant set: the Layers
 * tree of the set's frames, open on the selected frame, else on the set's
 * first frame, its own example's Light frame. The Action renders no
 * registered component, so the tree lists elements alone. With no frame
 * selected, Selection holds its hint. With Disabled's frame selected, the
 * Props tab edits Disabled.
 */
export function ActionInspect({
  disabled,
  frames,
}: {
  /** Disabled's frame, which choosing Disabled selected. */
  disabled?: CanvasFrameSpec | undefined;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
}) {
  const selected = disabled !== undefined;
  const nodes = selected ? ACTION_LAYERS.disabled : ACTION_LAYERS.own;
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone={selected}
          current={disabled?.id}
          frameLinks={ACTION_FRAMES}
          frames={{ frames: listedFrames(frames) }}
          nodes={nodes}
          selected={selected}
        />
      }
    >
      {disabled === undefined ? (
        <InspectSelection />
      ) : (
        <InspectFrameSelected
          frame={disabled}
          initial
          nodes={nodes}
          props={<ActionDisabledControls />}
          subject={ACTION_SUBJECT}
          tab="props"
        />
      )}
    </InspectBody>
  );
}

/**
 * Inspect for the Toolbar, a composed component, on its variant set: the
 * Layers tree of the set's frames, open on Toolbar · Light, the first one,
 * whose rows open down to the Toolbar's two Actions, each opening its
 * selection. With one of the Actions selected on that frame, its row is
 * marked, and the Action fills the Selection section. With nothing selected,
 * Selection holds its hint.
 */
export function ToolbarInspect({
  design,
  frames,
  selected,
}: {
  /** The artboard that renders this Inspect. */
  design: CanvasDestination;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
  /** The Action that the reader selected on the Toolbar · Light frame. */
  selected?: ToolbarInstanceId | undefined;
}) {
  const instance =
    selected === undefined ? undefined : TOOLBAR_INSTANCES[selected];
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone={instance !== undefined}
          current={instance?.frame.id}
          frames={{ frames: listedFrames(frames) }}
          nodes={TOOLBAR_LAYERS.nodes}
          view={{
            selected: layerAt(TOOLBAR_LAYERS.nodes, instance?.page),
            design,
          }}
        />
      }
    >
      {instance === undefined ? (
        <InspectSelection />
      ) : (
        <InspectSelected initial instance={instance} />
      )}
    </InspectBody>
  );
}
