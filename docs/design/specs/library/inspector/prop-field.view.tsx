import { mockLink } from "@mokly/mokly";

import { PropFieldFrame } from "../../../../../packages/ui/src/prop-field/prop-field.js";
import { CONTROLS_COPY } from "../../components/controls/parts/copy.js";

import type { PropFieldProps } from "./prop-field.js";

/**
 * The shipped prop field around the native control that the caller's slot
 * holds. An optional field draws the Set check box and the Not set line, and
 * an edited field its Undo, which opens the artboard without the edit where
 * one exists.
 */
export function PropFieldView({
  label,
  inputId,
  description,
  edited = false,
  error,
  optional,
  supplied,
  control,
  undo,
}: PropFieldProps) {
  return (
    <PropFieldFrame
      description={description ?? ""}
      disabled={false}
      edited={edited}
      error={error}
      id={inputId}
      input={control}
      label={label}
      optional={optional}
      supplied={supplied}
      undoHref={undo === undefined ? undefined : mockLink(undo)}
      wording={{
        notSet: CONTROLS_COPY.notSet,
        set: CONTROLS_COPY.set(label),
        setAction: CONTROLS_COPY.setAction,
        undo: CONTROLS_COPY.undo(label),
      }}
    />
  );
}
