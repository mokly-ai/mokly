/**
 * The fields of the Props tab: one compact row for each control, its name in
 * a label column, then its value, and the undo of an edited value in a column
 * of its own. The help and the error follow under the value. An optional
 * field shows a value that can be cleared, or a dashed line that says that it
 * is not set and offers Set. The field names only its visible help or error
 * as its control's description. A static depiction that runs no script frames
 * a native control that it draws itself.
 */

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

import {
  FieldFrame,
  type FieldFrameProps,
  type PropFieldWording,
} from "./field-frame.js";
import { PropInput, type PropFieldControl } from "./prop-input.js";

export type { PropFieldWording } from "./field-frame.js";
export type { PropFieldControl } from "./prop-input.js";
export { ReadOnlyRows, type ReadOnlyRow } from "./read-only-rows.js";

/** The rows of the fields, in their order. */
export function PropFields({ children }: { children?: ReactNode }) {
  return <div className="mbk-control-rows mbk-reset">{children}</div>;
}

/**
 * Moves the focus to the field's control, or to its Set check box while the
 * control hides, once Undo removed its own button.
 */
function useUndoFocus(
  row: RefObject<HTMLDivElement | null>,
  edited: boolean,
  onUndo: (() => void) | undefined,
): () => void {
  const undone = useRef(false);
  useLayoutEffect(() => {
    if (!undone.current || edited) return;
    undone.current = false;
    row.current
      ?.querySelector<HTMLElement>(
        "[data-prop-control]:not([hidden]), .mbk-control-set > input",
      )
      ?.focus();
  });
  return () => {
    undone.current = true;
    onUndo?.();
  };
}

/**
 * One field. Its help has the id `{id}-help` and its error `{id}-error`. A
 * field shows its help while it has a value and no error.
 */
export function PropField({
  control,
  description,
  disabled,
  edited = false,
  error,
  id,
  label,
  name,
  onChange,
  onSupply,
  onUndo,
  optional,
  supplied,
  value,
  wording,
}: {
  control: PropFieldControl;
  /** The field's help, or empty when it has none. */
  description: string;
  disabled: boolean;
  /** Whether the reader changed the prop, which marks the row and offers Undo. */
  edited?: boolean | undefined;
  /** Why the value is not valid. */
  error?: string | undefined;
  /** The id of the control, unique in the document. */
  id: string;
  label: string;
  /** The prop's name, which the control carries in `data-prop-control`. */
  name: string;
  /**
   * Receives each value that the reader enters, and whether to apply it at
   * once, as a select or a check box asks, or after the typing settles.
   */
  onChange?:
    ((value: boolean | string, immediate: boolean) => void) | undefined;
  /** Receives whether the reader supplies an optional field. */
  onSupply?: ((supplied: boolean) => void) | undefined;
  /** Receives each press of Undo, which takes the reader's change back. */
  onUndo?: (() => void) | undefined;
  optional: boolean;
  /** Whether the prop has a value, which shows the control. */
  supplied: boolean;
  value: boolean | string;
  wording: PropFieldWording;
}) {
  const row = useRef<HTMLDivElement>(null);
  const undo = useUndoFocus(row, edited, onUndo);
  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      edited={edited}
      error={error}
      id={id}
      label={label}
      nativeSupply={false}
      onSupply={onSupply}
      optional={optional}
      rowRef={row}
      supplied={supplied}
      undo={
        <button
          aria-label={wording.undo}
          className="mbk-control-undo mbk-reset"
          disabled={disabled}
          onClick={undo}
          title={wording.undo}
          type="button"
        >
          <CanvasIcon name="undo" size={13} />
        </button>
      }
      wording={wording}
    >
      <PropInput
        control={control}
        describedBy={
          error !== undefined
            ? `${id}-error`
            : description
              ? `${id}-help`
              : undefined
        }
        disabled={disabled}
        id={id}
        invalid={error !== undefined}
        name={name}
        onChange={(next, immediate) => onChange?.(next, immediate)}
        supplied={supplied}
        value={value}
      />
    </FieldFrame>
  );
}

/**
 * One field of a static depiction, around a native control that the host
 * draws itself: an input or a select with the field's id. The control carries
 * the id of the help or the error that describes it, its invalid state, and
 * its value. The help and the error take the ids of `PropField`. A static
 * depiction runs no script, so an optional field draws both its control and
 * its Not set line under `data-native-supply`, and the package stylesheet
 * shows the one that matches the Set check box. The Undo of an edited field
 * opens an address, or is a picture of itself without one.
 */
export function PropFieldFrame({
  input,
  undoHref,
  ...frame
}: FieldFrameProps & {
  /** The native control. */
  input: ReactNode;
  /** The address that Undo opens, such as a document without the edit. */
  undoHref?: string | undefined;
}) {
  const { undo } = frame.wording;
  const icon = <CanvasIcon name="undo" size={13} />;
  return (
    <FieldFrame
      {...frame}
      nativeSupply
      undo={
        undoHref === undefined ? (
          <span
            aria-label={undo}
            className="mbk-control-undo mbk-reset"
            role="img"
          >
            {icon}
          </span>
        ) : (
          <a
            aria-label={undo}
            className="mbk-control-undo mbk-reset"
            href={undoHref}
            title={undo}
          >
            {icon}
          </a>
        )
      }
    >
      {input}
    </FieldFrame>
  );
}
