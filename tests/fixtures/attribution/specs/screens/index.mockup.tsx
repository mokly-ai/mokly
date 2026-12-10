import { defineScreen } from "@mokly/mokly";

import { searchBar } from "../components/index.mockup.js";

export const start = defineScreen({
  slug: "start",
  title: "Start search",
  description: "Enter a search and choose filters.",
  relatedDocs: [],
  render: () => <searchBar.Component filters query="search" />,
});

export const finish = defineScreen({
  slug: "finish",
  title: "Results",
  description: "The end of the search.",
  relatedDocs: [],
  render: () => <h1>Results</h1>,
});
