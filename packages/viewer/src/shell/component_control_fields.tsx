/**
 * Declarative prop controls with explicit optional supply and field errors.
 * This container derives each field's label, help, error, and scoped id from
 * the shown entry's controls and schema, and `@mokly/ui/prop-field` renders
 * the fields.
 */

import type { ComponentControl } from "@mokly/model";
import {
  PropField,
  PropFields,
  type PropFieldControl,
} from "@mokly/ui/prop-field";

import { optionalProperty } from "../components/props.js";

import { CONTROLS_COPY } from "./component_controls_copy.js";
import { draftField, type ControlDraftField } from "./control_fields.js";
import { numberInputBounds } from "./control_numbers.js";
import {
  controlEntries,
  type ControlDraft,
  type ControlTarget,
} from "./control_values.js";
import { useShellIdentifierScope } from "./identifier_context.js";

/** The control of a field: its kind, a number's HTML bounds, or a select's choices. */
function fieldControl(control: ComponentControl): PropFieldControl {
  if (control.kind === "number")
    return { kind: "number", ...numberInputBounds(control) };
  if (control.kind === "select")
    return {
      kind: "select",
      options: control.options.map((option) => option.label),
      placeholder: CONTROLS_COPY.chooseValue,
    };
  return { kind: control.kind };
}

/**
 * Native form fields for every control of the shown entry, one row each: the
 * field's name in a label column, its value, the undo of an edit, and its help
 * or error. A required prop without a value shows its empty control, because
 * only an optional prop can be set again with Set.
 */
export function ComponentControlFields({
  disabled,
  draft,
  edited,
  errors,
  onChange,
  onUndo,
  target,
}: {
  disabled: boolean;
  draft: ControlDraft;
  /** The props that the reader changed, each of which offers its Undo. */
  edited: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  onChange(key: string, field: ControlDraftField, immediate: boolean): void;
  onUndo(key: string): void;
  target: ControlTarget;
}) {
  const identifier = useShellIdentifierScope();
  return (
    <PropFields>
      {controlEntries(target).map(([key, control]) => {
        const field = draft[key]!;
        const optional = optionalProperty(target.propSchema, key);
        const missing = !field.supplied && !optional;
        const label =
          control.label ?? target.propSchema.properties?.[key]?.title ?? key;
        const bounds =
          control.kind === "number" ? numberInputBounds(control) : undefined;
        const help =
          control.description ??
          target.propSchema.properties?.[key]?.description ??
          (control.kind === "number"
            ? CONTROLS_COPY.range(bounds?.min, bounds?.max, control.step)
            : "");
        const error = Object.hasOwn(errors, key) ? errors[key] : undefined;
        return (
          <PropField
            control={fieldControl(control)}
            description={help}
            disabled={disabled}
            edited={edited.has(key)}
            error={error}
            id={identifier(`mb-prop-${target.path}-${key}`)}
            key={key}
            label={label}
            name={key}
            onChange={(value, immediate) =>
              onChange(key, { supplied: true, value }, immediate)
            }
            onSupply={(supplied) => onChange(key, { ...field, supplied }, true)}
            onUndo={() => onUndo(key)}
            optional={optional}
            supplied={field.supplied || missing}
            value={missing ? draftField(control, undefined).value : field.value}
            wording={{
              notSet: CONTROLS_COPY.notSet,
              set: CONTROLS_COPY.set(label),
              setAction: CONTROLS_COPY.setAction,
              undo: CONTROLS_COPY.undo(label),
            }}
          />
        );
      })}
    </PropFields>
  );
}
