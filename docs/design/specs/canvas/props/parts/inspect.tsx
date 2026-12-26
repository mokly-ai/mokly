import type { ReactNode } from "react";

import type { PendingDetails } from "../../loading/parts/details.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import {
  InspectBody,
  InspectLayers,
  listedFrames,
} from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { ACTION_LAYERS } from "../../parts/layer_components.js";
import type { LayerNode } from "../../parts/layers.js";
import { ACTION_SUBJECT } from "../../parts/set_inspect.js";

/** A saved variant of the Action that the Props states choose. */
export type ChosenVariant = "default" | "disabled";

/** The title of each chosen variant, as its frames and Props name it. */
export const VARIANT_TITLES: Record<ChosenVariant, string> = {
  default: "Default",
  disabled: "Disabled",
};

/** The Layers tree of each chosen variant's page. */
const LAYERS: Record<ChosenVariant, readonly LayerNode[]> = {
  default: ACTION_LAYERS.default,
  disabled: ACTION_LAYERS.disabled,
};

/**
 * Inspect for the Action with a saved variant chosen: the Layers tree of the
 * set's frames, open on the chosen variant's selected frame, and the
 * Selection section on its Props tab, with the body of the depicted state.
 * The Action renders no registered component, so its tree lists elements
 * alone. Until the route's details arrive, no frame's page is ready, so the
 * tree waits for the component preview, also after a failed load.
 */
export function ChosenVariantInspect({
  chosen,
  details,
  edited = false,
  frame,
  frames,
  props,
}: {
  chosen: ChosenVariant;
  /** The route's details while they load or failed; they arrived by default. */
  details?: PendingDetails | undefined;
  /** The reader edited the variant's props, which its frames' rows mark. */
  edited?: boolean | undefined;
  /** The chosen variant's frame, which choosing the variant selected. */
  frame: CanvasFrameSpec;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
  /** The body of the Props tab. */
  props: ReactNode;
}) {
  const nodes = LAYERS[chosen];
  const ready = details === undefined;
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone
          current={frame.id}
          frames={{
            frames: listedFrames(
              frames,
              ({ variant }) => edited && variant === chosen,
            ),
          }}
          nodes={nodes}
          selected
          status={ready ? "elements" : "waiting"}
        />
      }
    >
      <InspectFrameSelected
        frame={frame}
        initial
        nodes={ready ? nodes : undefined}
        props={props}
        subject={ACTION_SUBJECT}
        tab="props"
      />
    </InspectBody>
  );
}
