/**
 * The Story and Storybook rows of a stories entry's Details, directly below
 * Source, under the
 * [Storybook links contract](../../../../docs/protocol/mokly-storybook-links.md#the-story-and-storybook-rows):
 * the name of the story that the page renders, then a link that opens the
 * same story in the published Storybook in a new tab. `showsStorybookLink`
 * of `@mokly/model` says from the entry's Changes facts whether the page
 * shows the link, and the Storybook row shows only for a story URL that is an
 * absolute web address, because a published index can carry any address. A
 * removed entry shows neither row. This container reads the entry, and
 * `@mokly/ui/metadata-row` and `@mokly/ui/external-link` draw the rows.
 */

import { showsStorybookLink } from "@mokly/model";
import {
  ExternalLink,
  webAddress,
  type WebAddress,
} from "@mokly/ui/external-link";
import { MetadataRow } from "@mokly/ui/metadata-row";

import type {
  ShellCatalogueComponent,
  ShellCatalogueRoutedEntry,
} from "../catalogue/scoped_types.js";

/**
 * The checked address of the shown story in the published Storybook, when
 * the page shows the link and its story URL is an absolute web address.
 */
function storybookAddress(
  entry: ShellCatalogueComponent,
): WebAddress | undefined {
  const url = entry.story?.url;
  return url !== undefined && showsStorybookLink(entry.changes)
    ? webAddress(url)
    : undefined;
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
  const address = storybookAddress(entry);
  return (
    <>
      <MetadataRow label="Story">{entry.story.name}</MetadataRow>
      {address === undefined ? null : (
        <MetadataRow label="Storybook">
          <ExternalLink address={address}>Open in Storybook</ExternalLink>
        </MetadataRow>
      )}
    </>
  );
}
