/** The props of a text field that the prop field tests share. */

import type { ComponentProps } from "react";

import type { PropField } from "../src/prop-field/prop-field.js";

export type FieldProps = ComponentProps<typeof PropField>;

/** A required text field without help, and the reports of its callbacks. */
export function field(
  props: Partial<FieldProps> = {},
  reports: unknown[][] = [],
): FieldProps {
  return {
    control: { kind: "text" },
    description: "",
    disabled: false,
    id: "root-mb-prop-action-label",
    label: "label",
    name: "label",
    onChange: (value, immediate) => reports.push(["change", value, immediate]),
    onSupply: (supplied) => reports.push(["supply", supplied]),
    onUndo: () => reports.push(["undo"]),
    optional: false,
    supplied: true,
    value: "Go",
    wording: {
      notSet: "Not set",
      set: "Set label",
      setAction: "Set",
      undo: "Undo label",
    },
    ...props,
  };
}

/** The id of the field. */
export const ID = "root-mb-prop-action-label";
