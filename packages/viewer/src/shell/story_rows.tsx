/**
 * The Story and Storybook rows of a stories entry's Details, directly below
 * Source, under the
 * [Storybook links contract](../../../../docs/protocol/mokly-storybook-links.md#the-story-and-storybook-rows):
 * the name of the story that the page renders, then a link that opens the
 * same story in the published Storybook in a new tab. The page of an entry
 * that Changes reports as added has no Storybook row, because the published
 * Storybook does not hold that story yet. While Changes is not ready, as in a
 * catalogue without Changes, every page with a story URL shows its link. A
 * removed entry shows neither row. This container reads the entry, and
 * `@mokly/ui/metadata-row` and `@mokly/ui/external-link` draw the rows.
 */

import { ExternalLink } from "@mokly/ui/external-link";
import { MetadataRow } from "@mokly/ui/metadata-row";

import type {
  ShellCatalogueComponent,
  ShellCatalogueRoutedEntry,
} from "../catalogue/scoped_types.js";

/**
 * The address of the shown story in the published Storybook, unless Changes
 * is ready and reports the entry as added.
 */
function storybookHref(entry: ShellCatalogueComponent): string | undefined {
  const added =
    entry.changes.status === "ready" && entry.changes.kind === "added";
  return added ? undefined : entry.story?.url;
}

export function StoryRows({
  entry,
  removed,
}: {
  entry: ShellCatalogueRoutedEntry;
  /** Whether the entry is a removed record, whose page shows neither row. */
  removed: boolean;
}) {
  if (removed || entry.kind !== "component" || entry.story === undefined)
    return null;
  const href = storybookHref(entry);
  return (
    <>
      <MetadataRow label="Story">{entry.story.name}</MetadataRow>
      {href === undefined ? null : (
        <MetadataRow label="Storybook">
          <ExternalLink href={href}>Open in Storybook</ExternalLink>
        </MetadataRow>
      )}
    </>
  );
}
