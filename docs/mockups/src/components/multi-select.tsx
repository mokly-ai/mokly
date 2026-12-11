import { ComboboxMultiSelect } from "@firna/ui/dropdown";

import { workspace } from "../fixtures/product";

import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

/**
 * The choices the saved variants pick from: the workspace's projects, from the
 * one fixture the account and settings families read their projects from.
 */
const projects = workspace.projects.map((project) => ({
  value: project.id,
  label: project.name,
}));

/** What the saved variants say under the field: what an empty field means. */
const hint = "Leave empty for all projects.";

/** One choice, as the registration serializes it. */
const optionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["value", "label"],
  properties: {
    value: { type: "string" },
    label: { type: "string" },
  },
} as const;

export const multiSelectInput = componentInput({
  ...componentMetadata(
    "Multi-select",
    "The Firna combobox a reader picks several choices with: a labelled field that holds each chosen value as a chip with its own remove control, a search input for the other choices, and an optional hint beneath it.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label", "values", "options"],
    properties: {
      label: { type: "string" },
      /** The values of the chosen options, in the order they were chosen. */
      values: { type: "array", items: { type: "string" } },
      options: { type: "array", items: optionSchema },
      placeholder: { type: "string" },
      hint: { type: "string" },
    },
  },
  props: { label: "Project access", values: [], options: projects, hint },
  controls: {
    label: { kind: "text" },
    placeholder: { kind: "text" },
    hint: { kind: "text" },
  },
  render: (
    { label, values, options, placeholder, hint: help },
    { viewport },
  ) => (
    <ComboboxMultiSelect
      label={label}
      values={[...values]}
      options={options.map((option) => ({
        value: option.value,
        label: option.label,
      }))}
      placeholder={placeholder}
      hint={help}
      onChange={staticNoop}
      size={viewport === "mobile" ? "lg" : "md"}
      testID="firna-multi-select"
    />
  ),
  variants: [
    {
      slug: "empty",
      title: "Empty",
      props: { label: "Project access", values: [], options: projects, hint },
    },
    {
      slug: "chosen",
      title: "Chosen",
      props: {
        label: "Project access",
        values: [projects[1].value],
        options: projects,
        hint,
      },
    },
  ],
});
