import { SegmentedControl } from "@firna/ui/segmented";

import { visibilityLines } from "../fixtures/project-visibility";

import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

export const segmentedInput = componentInput({
  ...componentMetadata(
    "Segmented control",
    "A labelled choice with one selected value, alone or as a form field.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label", "value", "options"],
    properties: {
      label: { type: "string" },
      value: { type: "string" },
      options: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label", "value"],
          properties: {
            label: { type: "string" },
            value: { type: "string" },
          },
        },
      },
      disabled: { type: "boolean" },
      /**
       * The choice is a field of a form: the package draws `label` above the
       * control, as a field's label, and it names the choice. Otherwise the
       * label only names it for assistive technology.
       */
      field: { type: "boolean" },
      /** The line the package draws under the control, which describes it. */
      helper: { type: "string" },
      /**
       * The choice keeps one line in a narrow column, such as a panel's tab:
       * the package's smaller density, one size down on each viewport.
       */
      compact: { type: "boolean" },
    },
  },
  props: {
    label: "Browse",
    value: "branches",
    options: [
      { label: "Branches", value: "branches" },
      { label: "Pull requests", value: "pull-requests" },
    ],
  },
  controls: {
    label: { kind: "text" },
    disabled: { kind: "boolean" },
    field: { kind: "boolean" },
    helper: { kind: "text" },
    compact: { kind: "boolean" },
  },
  render: (
    { label, options, value, disabled, field, helper, compact },
    { viewport },
  ) => (
    <SegmentedControl
      {...(field === true ? { label } : { accessibilityLabel: label })}
      hint={helper}
      options={options}
      value={value}
      disabled={disabled}
      onChange={staticNoop}
      animated={false}
      size={
        compact === true
          ? viewport === "mobile"
            ? "md"
            : "sm"
          : viewport === "mobile"
            ? "lg"
            : "md"
      }
      wrap={compact !== true}
      testID="firna-segmented"
    />
  ),
  variants: [
    {
      slug: "branches",
      title: "Branches",
      props: {
        label: "Browse",
        value: "branches",
        options: [
          { label: "Branches", value: "branches" },
          { label: "Pull requests", value: "pull-requests" },
        ],
      },
    },
    {
      slug: "pull-requests",
      title: "Pull requests",
      props: {
        label: "Browse",
        value: "pull-requests",
        options: [
          { label: "Branches", value: "branches" },
          { label: "Pull requests", value: "pull-requests" },
        ],
      },
    },
    {
      slug: "field",
      title: "Field",
      props: {
        label: "Visibility",
        value: "public",
        options: [
          { label: "Public", value: "public" },
          { label: "Private", value: "private" },
        ],
        field: true,
        helper: visibilityLines.public,
      },
    },
  ],
});
