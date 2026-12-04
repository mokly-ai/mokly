import { Textarea } from "@firna/ui/input";

import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

export const textareaInput = componentInput({
  ...componentMetadata(
    "Textarea",
    "A labelled comment, review summary or message to an agent.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label"],
    properties: {
      label: { type: "string" },
      value: { type: "string" },
      placeholder: { type: "string" },
      error: { type: "string" },
      disabled: { type: "boolean" },
      /**
       * The id of the label, which the field then draws for assistive
       * technology only, in place of its label row: for a field whose
       * placeholder shows the same words, such as a message composer's. The
       * field keeps its label association through this id, which is unique
       * in the document.
       */
      labelId: { type: "string" },
      /**
       * Draw the field with no box of its own, inside a box that holds it
       * with its controls, such as a message composer's.
       */
      plain: { type: "boolean" },
      /** The rows of text that the field shows, four by default. */
      rows: { type: "integer", minimum: 1 },
      /**
       * The rows up to which the field grows with its text, from `rows`, as
       * a message composer does. Without it, the field keeps the package's
       * own height.
       */
      maxRows: { type: "integer", minimum: 1 },
    },
  },
  props: { label: "Comment", value: "" },
  controls: {
    label: { kind: "text" },
    value: { kind: "text" },
    placeholder: { kind: "text" },
    error: { kind: "text" },
    disabled: { kind: "boolean" },
    plain: { kind: "boolean" },
  },
  render: (
    {
      label,
      value,
      placeholder,
      error,
      disabled,
      labelId,
      plain,
      rows = 4,
      maxRows,
    },
    { viewport },
  ) => (
    <div className="field-layout">
      {labelId !== undefined && (
        <span className="fo-sr-only" id={labelId}>
          {label}
        </span>
      )}
      <Textarea
        {...(labelId === undefined
          ? { label }
          : { "aria-labelledby": labelId })}
        {...(plain === true ? { variant: "plain" as const } : {})}
        value={value}
        placeholder={placeholder}
        error={error}
        size={viewport === "mobile" ? "lg" : "md"}
        numberOfLines={rows}
        {...(maxRows === undefined ? {} : { maxLines: maxRows })}
        onChangeText={staticNoop}
        editable={!disabled}
        aria-disabled={Boolean(disabled)}
        tabIndex={disabled ? -1 : 0}
        testID="firna-textarea"
      />
    </div>
  ),
  variants: [
    {
      slug: "empty",
      title: "Empty",
      props: { label: "Comment", value: "" },
    },
    {
      slug: "retry",
      title: "Retained draft",
      props: {
        label: "Comment",
        value: "The next step is clear on mobile.",
        error: "Comment couldn't be posted. Try again.",
      },
    },
  ],
});
