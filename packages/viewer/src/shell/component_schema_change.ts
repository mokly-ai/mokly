/**
 * An edit whose component or entry got another prop schema in a publication:
 * what its fields show under the new controls, and which overrides still fit.
 */

import { decodeProps } from "../components/codec.js";
import { optionalProperty } from "../components/props.js";
import type { ComponentOverride } from "../components/render_types.js";

import {
  draftField,
  fieldValue,
  fitsControl,
  type ControlDraftField,
} from "./control_fields.js";
import {
  validateControlDraft,
  validTogether,
  type ControlDraft,
  type ControlDraftScope,
  type ControlTarget,
} from "./control_values.js";

type Overrides = Readonly<Record<string, ComponentOverride>>;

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
 * of the same value, and it holds a value that the options lost. Another kind
 * of control takes only a value that fits it.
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
  if (before.kind !== control.kind && !fitsControl(target, name, value))
    return undefined;
  const carried = { ...draftField(control, value), supplied: true };
  return control.kind === "select" && carried.value === ""
    ? { ...carried, lost: value }
    : carried;
}

function enteredValue(
  control: ControlTarget["controls"][string],
  field: ControlDraftField,
): unknown {
  if (field.lost !== undefined) return field.lost;
  try {
    return fieldValue(control, field);
  } catch {
    return undefined;
  }
}

/** Whether a publication kept the prop schema and the controls. */
export function sameRules(
  before: Pick<ControlTarget, "controls" | "propSchema">,
  { controls, propSchema }: ControlTarget,
): boolean {
  return (
    JSON.stringify([before.controls, before.propSchema]) ===
    JSON.stringify([controls, propSchema])
  );
}

/**
 * The overrides of a draft that a publication asks to check again. Each valid
 * field gives its own. An invalid field keeps the override of its last render
 * while that fits. The props of an entry must also fit together, or else the
 * entry keeps its whole last render while that fits.
 */
export function recheckedOverrides(
  target: ControlTarget,
  draft: ControlDraft,
  kept: Overrides,
  scope: ControlDraftScope,
): Overrides {
  const last = fittingOverrides(kept, target);
  const overrides = Object.fromEntries(
    Object.entries(draft).flatMap(([name, field]) => {
      const own = validateControlDraft(target, { [name]: field }, "changed");
      if (own.overrides) return Object.entries(own.overrides);
      return Object.hasOwn(last, name) ? [[name, last[name]!] as const] : [];
    }),
  );
  if (scope === "changed") return overrides;
  const fits = (set: Overrides) => validTogether(target, given(target, set));
  return [overrides, last].find(fits) ?? {};
}

/** The overrides that Serve accepts under the schema and controls of `target`. */
export function fittingOverrides(
  overrides: Overrides,
  target: ControlTarget,
): Overrides {
  return Object.fromEntries(
    Object.entries(overrides).filter(([name, override]) =>
      override.kind === "set"
        ? fitsControl(target, name, override.value)
        : Object.hasOwn(target.controls, name) &&
          optionalProperty(target.propSchema, name),
    ),
  );
}

/**
 * The overrides of the last render that a later render can still use. When a
 * draft leaves a required prop without a value, the reader took its earlier
 * value out, so that value never comes back.
 */
export function keptOverrides(
  last: Overrides,
  target: ControlTarget,
  draft: ControlDraft,
): Overrides {
  return Object.fromEntries(
    Object.entries(last).filter(
      ([name]) =>
        draft[name]?.supplied !== false ||
        optionalProperty(target.propSchema, name),
    ),
  );
}

/** The saved props of an entry under these overrides. */
function given(target: ControlTarget, overrides: Overrides) {
  const props = new Map<string, unknown>(
    Object.entries(decodeProps(target.props)),
  );
  for (const [name, override] of Object.entries(overrides))
    if (override.kind === "set") props.set(name, override.value);
    else props.delete(name);
  return Object.fromEntries(props);
}
