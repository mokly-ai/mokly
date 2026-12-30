import { InputFrame } from "@firna/ui/input";
import type { InputFrameProps } from "@firna/ui/input";
import { useLayoutEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";

import { threadCopy } from "./copy";

type KeyPress = Parameters<NonNullable<InputFrameProps["onKeyPress"]>>[0];

/** The longest title that a thread takes, in characters. */
export const longestTitle = 120;

/**
 * The title's field in the row that Rename changes. It takes the focus with
 * the whole title selected. Enter keeps the new title, and so does a press
 * elsewhere, which takes the focus. Escape keeps the old one, and so does a
 * blank field.
 */
export function RowTitleField({
  title,
  onRename,
  onEnd,
}: {
  title: string;
  onRename: (title: string) => void;
  /** Close the field, with the focus back on the row or where it went. */
  onEnd: (back: boolean) => void;
}) {
  const [value, setValue] = useState(title);
  const field = useRef<TextInput>(null);
  const ended = useRef(false);
  useLayoutEffect(() => {
    const input: unknown = field.current;
    if (!(input instanceof HTMLInputElement)) return;
    input.focus({ preventScroll: true });
    input.select();
  }, []);
  const end = (keep: boolean, back: boolean) => {
    if (ended.current) return;
    ended.current = true;
    const next = value.trim();
    if (keep && next !== "" && next !== title) onRename(next);
    onEnd(back);
  };
  const onKeyPress = (event: KeyPress) => {
    const { key } = event.nativeEvent;
    if (key !== "Enter" && key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    end(key === "Enter", true);
  };
  return (
    <div className="fo-thread-field">
      <InputFrame
        inputRef={field}
        accessibilityLabel={threadCopy.field}
        variant="seamless"
        focusIndicator="none"
        size="xs"
        maxLength={longestTitle}
        value={value}
        onChangeText={setValue}
        onKeyPress={onKeyPress}
        onBlur={() => end(true, false)}
      />
    </div>
  );
}
