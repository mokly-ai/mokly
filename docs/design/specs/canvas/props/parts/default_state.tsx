import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { ActionValues } from "../../parts/component_props.js";
import { useChosenFrame } from "../../parts/picked_frames.js";

import type { PropsDestination } from "./destinations.js";
import { DefaultEditForm, type EditState } from "./forms.js";
import { ChosenVariantInspect } from "./inspect.js";
import { defaultFrames, pendingOverlays } from "./sketches.js";
import { ChosenVariantArtboard } from "./stage.js";
import { DEFAULT_SAVED } from "./values.js";

/** A depicted state of an edit of Default, the Action's chosen variant. */
export interface DefaultState {
  design: PropsDestination;
  /** The state of the edit form. */
  form: EditState;
  /** The values in the fields. */
  values: ActionValues;
  /**
   * The props that Default's frames render: the edits once a render
   * succeeds, and else the last valid props.
   */
  preview: ActionValues;
  /** A render of the edits is in flight. */
  pending?: boolean | undefined;
}

/** Whether the values differ from Default's saved props. */
function isEdited(values: ActionValues): boolean {
  return JSON.stringify(values) !== JSON.stringify(DEFAULT_SAVED);
}

/**
 * The Action's variant set with Default chosen, in one state of an edit:
 * Default's frames render the state's preview, a render in flight draws its
 * status over them, and Inspect opens its details at Props with the state's
 * form.
 */
export function DefaultStateArtboard({
  state,
  viewport,
}: {
  state: DefaultState;
  viewport: ArtboardViewport;
}) {
  const frames = defaultFrames(state.preview, state.pending);
  const frame = useChosenFrame(frames, "default", viewport);
  return (
    <ChosenVariantArtboard
      design={state.design}
      frame={frame}
      frames={frames}
      overlays={state.pending ? pendingOverlays() : undefined}
      panel={
        <ChosenVariantInspect
          chosen="default"
          edited={isEdited(state.values)}
          frame={frame}
          frames={frames}
          props={<DefaultEditForm state={state.form} values={state.values} />}
        />
      }
      viewport={viewport}
    />
  );
}
