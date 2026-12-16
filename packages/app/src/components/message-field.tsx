import { Textarea } from "@firna/ui/input";
import type { Ref } from "react";
import type { TextInput } from "react-native";

import { useCompact } from "../layout/viewport";
import type { Write } from "../settings/write";

/**
 * A message to an agent: the package Textarea with no box of its own, inside
 * a composer's box that holds it with its controls. Its placeholder shows the
 * words that name it, so it draws no label row, and its accessible name is
 * the same words. It grows with its text from `rows` up to eight rows, then
 * scrolls, as the catalogue's registered Textarea draws a composer's field.
 * It draws no focus ring, because the composer's box frames it and its caret
 * shows the focus. Enter sends the message through `onSubmit`, and
 * Shift+Enter starts a new line.
 */
export function MessageField({
  name,
  value,
  onChange,
  onSubmit,
  rows,
  disabled,
  field,
  testID,
}: {
  /** The words that name the field, which its placeholder shows. */
  name: string;
  value: string;
  onChange: (next: string) => void;
  /**
   * What Enter does: the press of the composer's send control. Enter never
   * starts a line while it is set, also when the control refuses the press.
   */
  onSubmit?: () => void;
  /** The rows of text that the field shows while it is short. */
  rows: number;
  /** Hold the text still while the write that sends it works. */
  disabled?: boolean;
  /** The field's handle, through which another control gives it the focus. */
  field?: Ref<TextInput>;
  testID?: string;
}) {
  const compact = useCompact();
  return (
    <Textarea
      accessibilityLabel={name}
      placeholder={name}
      variant="plain"
      focusIndicator="none"
      value={value}
      onChangeText={onChange}
      onKeyPress={
        onSubmit === undefined
          ? undefined
          : (event) => {
              if (!sendsOnEnter(event.nativeEvent)) return;
              event.preventDefault();
              onSubmit();
            }
      }
      size={compact ? "lg" : "md"}
      numberOfLines={rows}
      maxLines={8}
      editable={!disabled}
      inputRef={field}
      testID={testID}
    />
  );
}

/**
 * Whether a key press is Enter without Shift, outside an input method's
 * composition, such as a Japanese word that Enter confirms. The browser's
 * keydown carries the modifier and the composition, which are read only where
 * the event carries them. A browser that composes reports the keydown as 229.
 */
function sendsOnEnter(press: { key: string }): boolean {
  return (
    press.key === "Enter" &&
    !("shiftKey" in press && press.shiftKey === true) &&
    !("isComposing" in press && press.isComposing === true) &&
    !("keyCode" in press && press.keyCode === 229)
  );
}

/**
 * The press that Enter makes on a composer's send control: the control's own
 * press, which Enter skips while the control refuses it. The control refuses
 * it for its own reason, while its write has nothing to send, and while the
 * write works.
 */
export function sendOnEnter(
  refused: boolean,
  write: Pick<Write, "sendable" | "working">,
  onSend: () => void,
): () => void {
  return () => {
    if (refused || !write.sendable || write.working) return;
    onSend();
  };
}
