import type { ReactNode } from "react";

import type { PendingDetails } from "../../loading/parts/details.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectProps } from "../../parts/inspect.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { ACTION_LAYERS } from "../../parts/layer_components.js";
import type { LayerNode } from "../../parts/layers.js";

/** A saved variant of the Action that the Props states choose. */
export type ChosenVariant = "default" | "disabled";

/** The title of each chosen variant, as its frames and Props name it. */
export const VARIANT_TITLES: Record<ChosenVariant, string> = {
  default: "Default",
  disabled: "Disabled",
};

/** The Props section of a state: its body, with its count where known. */
interface PropsSection {
  count?: number | undefined;
  body: ReactNode;
}

/** The Layers tree of each chosen variant's page. */
const LAYERS: Record<ChosenVariant, readonly LayerNode[]> = {
  default: ACTION_LAYERS.default,
  disabled: ACTION_LAYERS.disabled,
};

/**
 * Inspect for the Action with a saved variant chosen: the Layers tree of the
 * chosen variant's selected frame, the selected frame in the Selection
 * section, and the Props section unfolded with the body of the depicted
 * state, which the details open scrolled to. The Action renders no
 * registered component, so its tree lists elements alone. Until the route's
 * details arrive, no frame mounts, so the tree waits for the component
 * preview, also after a failed load.
 */
export function ChosenVariantInspect({
  chosen,
  details,
  frame,
  props,
}: {
  chosen: ChosenVariant;
  /** The route's details while they load or failed; they arrived by default. */
  details?: PendingDetails | undefined;
  /** The chosen variant's frame, which choosing the variant selected. */
  frame: CanvasFrameSpec;
  props: PropsSection;
}) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={[frame]}
          nodes={LAYERS[chosen]}
          status={details === undefined ? "elements" : "waiting"}
        />
      }
    >
      <InspectFrameSelected frame={frame} variant={VARIANT_TITLES[chosen]} />
      <InspectProps count={props.count} designed initial open>
        {props.body}
      </InspectProps>
    </InspectBody>
  );
}
