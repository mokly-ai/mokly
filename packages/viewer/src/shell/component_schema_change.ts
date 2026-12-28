/**
 * An edit whose component or entry got another prop schema in a publication:
 * what its fields show under the new controls, and which overrides still fit.
 */

import { optionalProperty } from "../components/props.js";
import type { ComponentOverride } from "../components/render_types.js";

import {
  draftField,
  fieldValue,
  fitsControl,
  type ControlDraftField,
} from "./control_fields.js";
import type { ControlDraft, ControlTarget } from "./control_values.js";

/**
 * The fields of a draft that `controls` checked, under the controls of
 * `target`. A field whose control is gone leaves the draft.
 */
export function carriedDraft(
  draft: ControlDraft,
  controls: ControlTarget["controls"],
  target: ControlTarget,
): ControlDraft {
  if (controls === target.controls) return draft;
  return Object.fromEntries(
    Object.entries(draft).flatMap(([name, field]) => {
      const carried = carriedField(name, field, controls, target);
      return carried ? [[name, carried] as const] : [];
    }),
  );
}

/**
 * A field keeps what the reader entered while its control keeps its kind. A
 * select names its option by position, so the field moves to the new position
 * of the same value. Another kind of control takes only a value that fits it.
 */
function carriedField(
  name: string,
  field: ControlDraftField,
  controls: ControlTarget["controls"],
  target: ControlTarget,
): ControlDraftField | undefined {
  if (!Object.hasOwn(controls, name) || !Object.hasOwn(target.controls, name))
    return undefined;
  const before = controls[name]!;
  const control = target.controls[name]!;
  if (before.kind === control.kind && control.kind !== "select") return field;
  if (!field.supplied) return draftField(control, undefined);
  const value = enteredValue(before, field);
  return before.kind === control.kind || fitsControl(target, name, value)
    ? { ...draftField(control, value), supplied: true }
    : undefined;
}

function enteredValue(
  control: ControlTarget["controls"][string],
  field: ControlDraftField,
): unknown {
  try {
    return fieldValue(control, field);
  } catch {
    return undefined;
  }
}

/** The overrides that Serve accepts under the schema and controls of `target`. */
export function fittingOverrides(
  overrides: Readonly<Record<string, ComponentOverride>>,
  target: ControlTarget,
): Readonly<Record<string, ComponentOverride>> {
  return Object.fromEntries(
    Object.entries(overrides).filter(([name, override]) =>
      override.kind === "set"
        ? fitsControl(target, name, override.value)
        : Object.hasOwn(target.controls, name) &&
          optionalProperty(target.propSchema, name),
    ),
  );
}
