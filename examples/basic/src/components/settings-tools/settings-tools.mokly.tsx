import { defineComponent } from "@mokly/mokly";

import { toolbar } from "../toolbar/toolbar.mokly.js";

export const settingsTools = defineComponent({
  slug: "index",
  title: "Settings tools",
  description: "A search field and optional workspace actions.",
  relatedDocs: ["examples/basic/specs/example/workspace-guide.md"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["showToolbar"],
    properties: {
      query: { type: "string" },
      showToolbar: { type: "boolean" },
    },
  } as const,
  props: { showToolbar: false },
  controls: {
    showToolbar: { kind: "boolean", label: "Show toolbar" },
    query: { kind: "text", label: "Query" },
  },
  render: ({ query, showToolbar }) => (
    <section>
      <label>
        Search settings <input type="search" defaultValue={query ?? ""} />
      </label>
      {showToolbar && (
        <toolbar.Component moklyInstance="toolbar" title="Workspace actions" />
      )}
    </section>
  ),
  variants: [
    {
      slug: "search",
      title: "Search",
      props: { query: "notifications", showToolbar: false },
    },
    { slug: "toolbar", title: "Toolbar open", props: { showToolbar: true } },
  ],
});
