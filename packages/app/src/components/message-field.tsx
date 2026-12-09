import { Textarea } from "@firna/ui/input";

import { useCompact } from "../layout/viewport";

/**
 * A message to an agent: the package Textarea with no box of its own, inside
 * a composer's box that holds it with its controls. Its placeholder shows the
 * words that name it, so it draws no label row, and its accessible name is
 * the same words. It grows with its text from `rows` up to eight rows, then
 * scrolls, as the catalogue's registered Textarea draws a composer's field.
 */
export function MessageField({
  name,
  value,
  onChange,
  rows,
  disabled,
  testID,
}: {
  /** The words that name the field, which its placeholder shows. */
  name: string;
  value: string;
  onChange: (next: string) => void;
  /** The rows of text that the field shows while it is short. */
  rows: number;
  /** Hold the text still while the write that sends it works. */
  disabled?: boolean;
  testID?: string;
}) {
  const compact = useCompact();
  return (
    <Textarea
      accessibilityLabel={name}
      placeholder={name}
      variant="plain"
      value={value}
      onChangeText={onChange}
      size={compact ? "lg" : "md"}
      numberOfLines={rows}
      maxLines={8}
      editable={!disabled}
      testID={testID}
    />
  );
}
