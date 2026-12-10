import { defineScreen } from "@mokly/mokly";

import {
  chip,
  field,
  guidance,
  row,
  searchBar,
  statusBadge,
} from "./components/index.mockup.js";

export default defineScreen({
  title: "Search filters",
  description: "Filter the results of a search.",
  relatedDocs: [],
  colorSchemes: ["light"],
  render: () => (
    <main>
      <searchBar.Component
        moklyInstance="bar"
        filters={false}
        query="QUERY_BEFORE"
      />
      <guidance.Component moklyInstance="guidance" title="TITLE_BEFORE" />
      <chip.Component
        moklyInstance="target"
        label="Results"
        destination="screens/start"
      />
      <statusBadge.Component moklyInstance="status" status="unmodified" />
      <field.Component
        moklyInstance="field"
        control={<input defaultValue="VALUE_BEFORE" />}
      />
      <row.Component moklyInstance="slot">SLOT_BEFORE</row.Component>
      {["first", "second"].map((id) => (
        <chip.Component key={id} moklyInstance={id} label="Filter" />
      ))}
    </main>
  ),
});
