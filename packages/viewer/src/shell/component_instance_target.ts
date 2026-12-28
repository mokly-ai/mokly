/**
 * The selected component of a page as a target of the Props form: its props
 * as the shown view gives them, and its component's controls.
 */

import { useMemo } from "react";

import type { ComponentWireProps } from "../components/prop_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import {
  useComponentSchemas,
  type ComponentSchemaState,
  type KnownSchema,
} from "./component_details.js";
import type { ComponentEdits } from "./component_edits.js";
import type { ControlTarget } from "./control_values.js";
import { ENTRY_EDIT } from "./edit_overrides.js";
import { propsBefore } from "./edited_values.js";
import { instanceSlots, selectedInstanceRecord } from "./selection_details.js";

/** How the schema of the component at a path stands. */
export type ComponentSchemas = (path: string) => ComponentSchemaState;

/** The selected component, with its form's target once its controls arrive. */
export interface InstanceEditTarget {
  /** The instance's key, which names its edit. */
  key: string;
  /** How the component's controls stand; none for an unknown component. */
  controls: ComponentSchemaState;
  target: ControlTarget | undefined;
}

export function useInstanceTarget({
  edits,
  frames,
  live,
  selected,
  views,
}: {
  edits: ComponentEdits;
  frames: readonly CanvasFramePlan[];
  /** Whether Serve edits props here, so the form needs the controls. */
  live: boolean;
  selected: CanvasSelected | undefined;
  /** The shown views, an edit's renders included. */
  views: readonly GeneratedComponentView[];
}): { instance: InstanceEditTarget | undefined; schemas: ComponentSchemas } {
  const record = useMemo(
    () => selectedInstanceRecord(selected, frames, views),
    [frames, selected, views],
  );
  const edited = [...edits.targets].flatMap(([key, { path }]) =>
    key === ENTRY_EDIT ? [] : [path],
  );
  const path = record?.instance.componentId;
  const schemas = useComponentSchemas(
    live ? [...edited, ...(path === undefined ? [] : [path])] : [],
  );
  if (!live || !record || path === undefined)
    return { instance: undefined, schemas };
  const { instance, usage } = record;
  const controls = schemas(path);
  const known = formSchema(controls);
  return {
    instance: {
      key: instance.key,
      controls,
      target: known && {
        ...instanceTarget(edits, instance.key, path, known, instance.props),
        suppliedSlots: instanceSlots(usage, instance.key),
        title: instance.id,
      },
    },
    schemas,
  };
}

/** The schema of an open form, which keeps its fields while a new one loads. */
function formSchema(controls: ComponentSchemaState): KnownSchema | undefined {
  if (controls?.status === "ready") return controls;
  return controls?.status === "loading" ? controls.last : undefined;
}

/**
 * One instance as an edit's target. The check of its edit reads only the
 * props that the edit changed, and the edits keep their values, so a check
 * needs no `shown` props.
 */
export function instanceTarget(
  edits: ComponentEdits,
  key: string,
  path: string,
  { detailId, schema }: KnownSchema,
  shown: ComponentWireProps = {},
): ControlTarget {
  return {
    ...schema,
    detailId,
    kind: "component",
    path,
    props: propsBefore(edits, key, shown),
    removed: false,
    suppliedSlots: [],
    title: path,
  };
}
