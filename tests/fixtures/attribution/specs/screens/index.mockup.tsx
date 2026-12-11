import { defineScreen } from "@mokly/mokly";

import { searchBar } from "../components/index.mockup.js";

export const start = defineScreen({
  slug: "start",
  title: "Start search",
  description: "Enter a search and choose filters.",
  relatedDocs: [],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["filters"],
    properties: { filters: { type: "boolean" } },
  } as const,
  props: { filters: true },
  variants: [
    { slug: "loading", title: "Loading", props: { filters: false } },
    { slug: "failed", title: "Failed", props: { filters: true } },
  ],
  render: ({ filters }) => (
    <searchBar.Component filters={filters} query="search" />
  ),
});

export const finish = defineScreen({
  slug: "finish",
  title: "Results",
  description: "The end of the search.",
  relatedDocs: [],
  render: () => <h1>Results</h1>,
});
