/**
 * The frame of one field of the Props tab, around the control that a live
 * field or a static depiction puts in it.
 */

import type { ReactNode, RefObject } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

/** The wording of one field, which the host supplies. */
export interface PropFieldWording {
  /** The name of the check box that supplies an optional field, such as "Set label". */
  set: string;
  /** The visible label of that check box while the field has no value, such as "Set". */
  setAction: string;
  /** The line of a field without a value, such as "Not set". */
  notSet: string;
  /** The name of the button that takes an edit back, such as "Undo label". */
  undo: string;
}

/** What a field's frame shows around its control. */
export interface FieldFrameProps {
  /** The field's help, or empty when it has none. */
  description: string;
  disabled: boolean;
  /** Whether the prop differs from its saved value. */
  edited?: boolean | undefined;
  /** Why the value is not valid. */
  error?: string | undefined;
  /** The id of the control, unique in the document. */
  id: string;
  label: string;
  /** Receives whether the reader supplies an optional field. */
  onSupply?: ((supplied: boolean) => void) | undefined;
  optional: boolean;
  /** Whether the prop has a value. */
  supplied: boolean;
  wording: PropFieldWording;
}

/**
 * The frame of one field: the label column, the line of the value with the
 * check box that supplies an optional field, the help and the error under it,
 * and the undo of an edited value.
 */
export function FieldFrame({
  children,
  description,
  disabled,
  edited = false,
  error,
  id,
  label,
  nativeSupply,
  onSupply,
  optional,
  rowRef,
  supplied,
  undo,
  wording,
}: FieldFrameProps & {
  /** The control. */
  children: ReactNode;
  /** Whether the Set check box alone shows the field's state, without a script. */
  nativeSupply: boolean;
  /** Receives the row, whose control takes the focus after Undo. */
  rowRef?: RefObject<HTMLDivElement | null> | undefined;
  /** The undo of the edited value, which an unedited field leaves out. */
  undo: ReactNode;
}) {
  // An optional field whose Set check box shows its state without a script
  // draws both states under its marker.
  const native = nativeSupply && optional;
  return (
    <div
      className="mbk-control-field mbk-reset"
      data-native-supply={native ? "" : undefined}
      data-prop-edited={edited ? "" : undefined}
      ref={rowRef}
    >
      <label className="mbk-control-label mbk-reset" htmlFor={id}>
        {label}
      </label>
      <div className="mbk-control-value mbk-reset">
        <div className="mbk-control-line mbk-reset">
          {children}
          {supplied && !native ? null : (
            <span className="mbk-control-unset mbk-reset">
              {wording.notSet}
            </span>
          )}
          {optional ? (
            <label className="mbk-control-set mbk-reset" title={wording.set}>
              <input
                aria-label={wording.set}
                checked={supplied}
                className="mbk-reset"
                disabled={disabled}
                onChange={(event) => onSupply?.(event.currentTarget.checked)}
                type="checkbox"
              />
              <span aria-hidden="true" className="mbk-control-supply mbk-reset">
                {wording.setAction}
              </span>
              <CanvasIcon name="close" size={12} />
            </label>
          ) : null}
        </div>
        <small
          className="mbk-reset"
          hidden={!description || error !== undefined || (!supplied && !native)}
          id={`${id}-help`}
        >
          {description}
        </small>
        <small
          className="mbk-control-error mbk-reset"
          hidden={error === undefined}
          id={`${id}-error`}
        >
          {error}
        </small>
      </div>
      {edited ? undo : null}
    </div>
  );
}
