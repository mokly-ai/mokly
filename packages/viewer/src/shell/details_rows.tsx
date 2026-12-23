/**
 * The Details row of the entry's head that lists its tags.
 * `@mokly/ui/metadata-row` renders the row and its chips.
 */

import { MetadataChips, MetadataRow } from "@mokly/ui/metadata-row";

import { TagChip } from "./tags.js";

/**
 * The tags an entry declares. Each chip is a control: the Browse client enters
 * `tag:<tag>` in the search field for it, so an unenhanced page still reads the
 * tags as text.
 */
export function TagChips(props: { values: readonly string[] }) {
  if (props.values.length === 0) {
    return null;
  }
  return (
    <MetadataRow label="Tags">
      <MetadataChips>
        {props.values.map((tag) => (
          <TagChip key={tag} tag={tag} />
        ))}
      </MetadataChips>
    </MetadataRow>
  );
}
