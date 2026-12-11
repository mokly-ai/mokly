import {
  ActionDisabledControls,
  ChooseVariant,
  ToolbarControls,
  VARIANT_FIELDS,
} from "./component_props.js";
import type { CanvasDestination } from "./destinations.js";
import type { CanvasFrameSpec } from "./frames.js";
import { InspectFold, InspectSelection } from "./inspect.js";
import { ActionUsage, ToolbarUsage } from "./inspect_folds.js";
import { InspectBody, InspectLayers, layerAt } from "./inspect_layers.js";
import { InspectFrameSelected, InspectSelected } from "./inspect_selection.js";
import {
  TOOLBAR_INSTANCES,
  type ToolbarInstanceId,
} from "./instance_records.js";
import type { SelectionFrame } from "./instances.js";
import { ACTION_LAYERS, TOOLBAR_LAYERS } from "./layer_components.js";

/**
 * Inspect for the Action, a leaf component, on its variant set: the Layers
 * tree of the selected frame's page, else of the set's first frame, its own
 * example's Light frame. The Action renders no registered component, so the
 * tree lists elements alone. With no frame selected, Selection holds its
 * hint, and Props, unfolded, asks for a variant. With Disabled's frame
 * selected, Selection names the frame, and Props edits Disabled, which the
 * details open scrolled to. Usage lists the Action's consumers.
 */
export function ActionInspect({
  disabled,
  first,
}: {
  /** Disabled's frame, which choosing Disabled selected. */
  disabled?: CanvasFrameSpec | undefined;
  /** The set's first frame, whose page the tree lists while none is selected. */
  first: SelectionFrame;
}) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={[disabled ?? first]}
          nodes={
            disabled === undefined ? ACTION_LAYERS.own : ACTION_LAYERS.disabled
          }
        />
      }
    >
      {disabled === undefined ? (
        <InspectSelection />
      ) : (
        <InspectFrameSelected frame={disabled} variant="Disabled" />
      )}
      <InspectFold
        count={
          disabled === undefined ? undefined : VARIANT_FIELDS["action-disabled"]
        }
        initial={disabled !== undefined}
        name="props"
        open
        title="Props"
      >
        {disabled === undefined ? (
          <ChooseVariant />
        ) : (
          <ActionDisabledControls />
        )}
      </InspectFold>
      <InspectFold count={3} name="usage" title="Usage">
        <ActionUsage />
      </InspectFold>
    </InspectBody>
  );
}

/**
 * Inspect for the Toolbar, a composed component, on its variant set: the
 * Layers tree of the Toolbar · Light frame, the set's first frame, whose rows
 * open down to the Toolbar's two Actions, each opening its selection. With
 * one of the Actions selected on that frame, its row is marked, the Action
 * fills the Selection section, and Props edits the Toolbar's own props. With
 * nothing selected, Selection holds its hint, and Props, unfolded, asks for a
 * variant. Usage lists the Toolbar's consumers.
 */
export function ToolbarInspect({
  design,
  first,
  selected,
}: {
  /** The artboard that renders this Inspect. */
  design: CanvasDestination;
  /** The set's first frame, whose page the tree lists while none is selected. */
  first: SelectionFrame;
  /** The Action that the reader selected on the Toolbar · Light frame. */
  selected?: ToolbarInstanceId | undefined;
}) {
  const instance =
    selected === undefined ? undefined : TOOLBAR_INSTANCES[selected];
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={[instance?.frame ?? first]}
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
      <InspectFold
        count={instance === undefined ? undefined : VARIANT_FIELDS.toolbar}
        name="props"
        open={instance === undefined}
        title="Props"
      >
        {instance === undefined ? <ChooseVariant /> : <ToolbarControls />}
      </InspectFold>
      <InspectFold count={2} name="usage" title="Usage">
        <ToolbarUsage />
      </InspectFold>
    </InspectBody>
  );
}
