import { defineComponent } from "@mokly/mokly";

import { Chip, SearchBar } from "./views.js";

const emptySchema = {
  type: "object",
  additionalProperties: false,
  properties: {},
} as const;

export const chip = defineComponent({
  slug: "chip",
  title: "Chip",
  description: "A label that can link to another screen.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label"],
    properties: { label: { type: "string" }, destination: { type: "string" } },
  } as const,
  props: { label: "forms" },
  variants: [
    {
      slug: "default",
      title: "Default",
      props: { label: "forms", destination: "screens/start" },
    },
    { slug: "inactive", title: "Inactive", props: { label: "onboarding" } },
  ],
  render: Chip,
});

export const picker = defineComponent({
  slug: "picker",
  title: "Picker",
  description: "A group of filters.",
  relatedDocs: [],
  propSchema: emptySchema,
  render: () => (
    <nav>
      <chip.Component moklyInstance="filter" label="forms" />
    </nav>
  ),
});

export const searchBar = defineComponent({
  slug: "search-bar",
  title: "Search bar",
  description: "A search field and its filters.",
  relatedDocs: [],
  stylesheets: ["styles/search-bar.css"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["filters"],
    properties: { query: { type: "string" }, filters: { type: "boolean" } },
  } as const,
  props: { filters: false },
  variants: [
    { slug: "default", title: "Default", props: { filters: false } },
    {
      slug: "search",
      title: "Search",
      props: { filters: false, query: "forms" },
    },
    { slug: "picker", title: "Picker", props: { filters: true } },
  ],
  render: ({ query, filters }) => (
    <SearchBar query={query}>{filters && <picker.Component />}</SearchBar>
  ),
});

export const guidance = defineComponent({
  slug: "guidance",
  title: "Guidance",
  description: "A heading that explains the next step.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["title"],
    properties: { title: { type: "string" } },
  } as const,
  props: { title: "Get started" },
  render: ({ title }) => <h2>{title}</h2>,
});

export const statusBadge = defineComponent({
  slug: "status",
  title: "Status",
  description: "The state of a search.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["status"],
    properties: { status: { enum: ["unmodified", "changed"] } },
  } as const,
  props: { status: "unmodified" },
  render: ({ status }) => <output>{status}</output>,
});

export const field = defineComponent({
  slug: "field",
  title: "Field",
  description: "A label and caller-supplied input.",
  relatedDocs: [],
  propSchema: emptySchema,
  slots: ["control"],
  render: ({ control }) => <label>Filter {control}</label>,
});

export const row = defineComponent({
  slug: "row",
  title: "Row",
  description: "A row of caller-supplied content.",
  relatedDocs: [],
  propSchema: emptySchema,
  slots: ["children"],
  render: ({ children }) => <p>{children}</p>,
});
