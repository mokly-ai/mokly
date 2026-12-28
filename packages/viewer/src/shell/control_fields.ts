/** One field of the Props form: its input, its value, and the check of the value. */

import type { ComponentControl } from "@mokly/model";

import type { VisualProps } from "../catalogue/scoped_types.js";
import { validateControlledValues } from "../components/controls.js";
import {
  isMultipleOf,
  validateProfileValue,
} from "../components/profile_value.js";
import type { PropPrimitive } from "../components/prop_types.js";
import { propertySchema } from "../components/props.js";

/** Input representation that preserves partial numeric and text edits. */
export interface ControlDraftField {
  supplied: boolean;
  value: boolean | string;
  /** The value that a select keeps while its options do not hold it. */
  lost?: unknown;
}

/** The field that shows `value`, or an unset field for `undefined`. */
export function draftField(
  control: ComponentControl,
  value: unknown,
): ControlDraftField {
  return {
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
}

/** The value that a supplied field holds; it throws when the field holds none. */
export function fieldValue(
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

/** Whether a value fits the prop's schema and its control. */
export function fitsControl(
  target: Pick<VisualProps, "controls" | "propSchema">,
  key: string,
  value: unknown,
): boolean {
  if (!Object.hasOwn(target.controls, key)) return false;
  try {
    checkControlValue(target, key, target.controls[key]!, value);
    return true;
  } catch {
    return false;
  }
}

/** Throw when a value breaks the prop's schema or its control's own bounds. */
export function checkControlValue(
  target: Pick<VisualProps, "propSchema">,
  key: string,
  control: ComponentControl,
  value: unknown,
): void {
  const property = propertySchema(target.propSchema, key);
  if (!property) throw new Error("undeclared prop");
  validateProfileValue(property, value, key);
  validateControlledValues(
    { [key]: control },
    { [key]: value } as Parameters<typeof validateControlledValues>[1],
    key,
  );
  if (
    control.kind === "number" &&
    control.step !== undefined &&
    !isMultipleOf(value as number, control.step)
  )
    throw new Error("off step");
}
