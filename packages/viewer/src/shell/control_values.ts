/** Pure draft and validation rules of the Props controls. */

import type { ComponentControl } from "@mokly/model";

import type {
  ShellCatalogueComponent,
  ShellCatalogueRoutedEntry,
  VisualProps,
} from "../catalogue/scoped_types.js";
import { decodeProps } from "../components/codec.js";
import { validateControlledValues } from "../components/controls.js";
import {
  isMultipleOf,
  validateProfileValue,
} from "../components/profile_value.js";
import type { PropPrimitive } from "../components/prop_types.js";
import {
  optionalProperty,
  propertySchema,
  validatePropValues,
} from "../components/props.js";
import type { ComponentOverride } from "../components/render_types.js";

import { CONTROLS_COPY } from "./component_controls_copy.js";
import { numberInputBounds } from "./control_numbers.js";

/** The shown entry whose props the controls edit: an entry's own or merged props. */
export interface ControlTarget extends VisualProps {
  path: string;
  /** The shown entry's own title, which the panel and its Reset name. */
  title: string;
  kind: "screen" | "component";
  suppliedSlots: readonly string[];
  removed: boolean;
}

/** Input representation that preserves partial numeric and text edits. */
export interface ControlDraftField {
  supplied: boolean;
  value: boolean | string;
}

/** Draft values keyed by declared controlled prop. */
export type ControlDraft = Readonly<Record<string, ControlDraftField>>;

/** The error key of props whose values are not valid together. */
export const WHOLE_PROPS_ERROR = "";

/**
 * What a draft's check covers: the `complete` props of an entry, or only the
 * fields of an instance that the reader `changed`. The view gives an instance
 * its other props, so Serve checks only the changed ones too.
 */
export type ControlDraftScope = "changed" | "complete";

/** Validated overrides and field-specific product errors. */
export interface ValidatedControlDraft {
  /**
   * The props that the reader changed whose value differs from the saved one,
   * or is not valid.
   */
  edited: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  overrides?: Readonly<Record<string, ComponentOverride>>;
}

/** Controls in the declaration order supplied by the entry detail. */
export function controlEntries(
  target: Pick<ControlTarget, "controls" | "controlOrder">,
): (readonly [string, ComponentControl])[] {
  return target.controlOrder.map(
    (key) => [key, target.controls[key]!] as const,
  );
}

/** Build a fresh form state from the shown entry's saved props. */
export function controlDraft(target: ControlTarget): ControlDraft {
  const values = decodeProps(target.props);
  return Object.fromEntries(
    controlEntries(target).map(([key, control]) => {
      const value = Object.hasOwn(values, key) ? values[key] : undefined;
      const field: ControlDraftField = {
        supplied: value !== undefined,
        value:
          control.kind === "boolean"
            ? value === true
            : control.kind === "select"
              ? String(
                  control.options.findIndex((option) =>
                    Object.is(option.value, value),
                  ),
                ).replace(/^-1$/, "")
              : value === undefined
                ? ""
                : Object.is(value, -0)
                  ? "-0"
                  : String(value),
      };
      return [key, field];
    }),
  );
}

/**
 * The fields of `draft` that do not show the saved props of `target`, by prop
 * name. A map holds them, because a prop can have the name of a member that
 * every object inherits, such as `toString`.
 */
export function changedFields(
  target: ControlTarget,
  draft: ControlDraft,
): ReadonlyMap<string, ControlDraftField> {
  const before = new Map(Object.entries(controlDraft(target)));
  return new Map(
    Object.entries(draft).filter(([name, field]) => {
      const old = before.get(name);
      return (
        old !== undefined &&
        (old.supplied !== field.supplied ||
          (field.supplied && old.value !== field.value))
      );
    }),
  );
}

/**
 * Validate a draft with the profile validator and the controls' own bounds,
 * including the zero-based step, without generating code. A field that the
 * draft lacks shows its saved value. Only a changed field gives an override or
 * an edited mark. In the `complete` scope, the changed fields are merged into
 * a fresh copy of the decoded saved props, so every field and the props
 * without a control get the whole-set validation too. In the `changed` scope,
 * no other prop can add an error, and only an optional prop can be unset.
 */
export function validateControlDraft(
  target: ControlTarget,
  draft: ControlDraft,
  scope: ControlDraftScope = "complete",
): ValidatedControlDraft {
  const props = decodeProps(target.props);
  const saved = new Map(Object.entries(props));
  const merged: Record<string, unknown> = { ...props };
  const overrides: Record<string, ComponentOverride> = {};
  const errors: Record<string, string> = {};
  const changed = changedFields(target, draft);
  const fields =
    scope === "changed"
      ? changed
      : new Map([...Object.entries(controlDraft(target)), ...changed]);
  for (const [key, control] of controlEntries(target)) {
    const field = fields.get(key);
    if (!field) continue;
    if (!field.supplied) {
      if (saved.get(key) !== undefined) overrides[key] = { kind: "unset" };
      delete merged[key];
      continue;
    }
    try {
      const value = fieldValue(control, field);
      const property = propertySchema(target.propSchema, key);
      if (!property) throw new Error("undeclared prop");
      validateProfileValue(property, value, key);
      validateControlledValues({ [key]: control }, { [key]: value }, key);
      if (
        control.kind === "number" &&
        control.step !== undefined &&
        !isMultipleOf(value as number, control.step)
      )
        throw new Error("off step");
      if (!changed.has(key)) continue;
      merged[key] = value;
      if (!Object.is(value, saved.get(key)))
        overrides[key] = { kind: "set", value };
    } catch {
      errors[key] = fieldError(target, key, control, field);
    }
  }
  const invalid = Object.keys(errors);
  const together =
    scope === "changed"
      ? unsetsOptional(target, overrides)
      : validTogether(target, merged);
  if (!invalid.length && !together)
    return {
      edited: new Set(Object.keys(overrides)),
      errors: { [WHOLE_PROPS_ERROR]: CONTROLS_COPY.invalidTogether },
    };
  return {
    edited: new Set([
      ...Object.keys(overrides),
      ...invalid.filter((key) => changed.has(key)),
    ]),
    errors,
    ...(invalid.length ? {} : { overrides }),
  };
}

/** Whether each prop that `overrides` unset is optional, as Serve asks. */
function unsetsOptional(
  target: ControlTarget,
  overrides: Readonly<Record<string, ComponentOverride>>,
): boolean {
  return Object.entries(overrides).every(
    ([key, { kind }]) =>
      kind === "set" || optionalProperty(target.propSchema, key),
  );
}

/** Whether the complete props of an entry fit its schema. */
function validTogether(
  target: ControlTarget,
  props: Readonly<Record<string, unknown>>,
): boolean {
  try {
    validatePropValues(target.propSchema, props, target.path);
    return true;
  } catch {
    return false;
  }
}

/**
 * A field's error names what a valid value looks like. A value inside the
 * range of a step-1 field that is not whole asks for a whole number.
 */
function fieldError(
  target: ControlTarget,
  key: string,
  control: ComponentControl,
  field: ControlDraftField,
): string {
  if (control.kind === "select") return CONTROLS_COPY.chooseAvailable;
  const property = propertySchema(target.propSchema, key);
  if (control.kind !== "number")
    return CONTROLS_COPY.textError(
      property?.minLength,
      (control.kind === "text" ? control.maxLength : undefined) ??
        property?.maxLength,
    );
  const { min, max } = numberInputBounds(control);
  const value = Number(field.value);
  const inside =
    String(field.value).trim() !== "" &&
    Number.isFinite(value) &&
    (min === undefined || value >= min) &&
    (max === undefined || value <= max);
  return inside && control.step === 1 && !Number.isInteger(value)
    ? CONTROLS_COPY.wholeNumberError(min, max)
    : CONTROLS_COPY.numberError(min, max, control.step);
}

function fieldValue(
  control: ComponentControl,
  field: ControlDraftField,
): PropPrimitive {
  if (control.kind === "boolean") return field.value === true;
  if (control.kind === "select") {
    const option =
      field.value === "" ? undefined : control.options[Number(field.value)];
    if (!option) throw new Error("no available option");
    return option.value;
  }
  if (control.kind === "number") {
    const value = Number(field.value);
    if (!String(field.value).trim() || !Number.isFinite(value))
      throw new Error("not a finite number");
    return value;
  }
  return String(field.value);
}

/** The entry the Props controls edit: the shown component row, or the screen. */
export function controlTarget(
  entry: ShellCatalogueRoutedEntry,
  row: { value: ShellCatalogueComponent; removed: boolean } | undefined,
  removed: boolean,
): ControlTarget | undefined {
  const target = entry.kind === "component" ? row?.value : entry;
  if (
    !target ||
    (target.kind !== "screen" && target.kind !== "component") ||
    target.props.status === "omitted"
  )
    return undefined;
  return {
    ...target.props.value,
    path: target.path,
    title: target.title,
    kind: target.kind,
    suppliedSlots: target.kind === "component" ? target.suppliedSlots : [],
    removed: row?.removed ?? removed,
  };
}
