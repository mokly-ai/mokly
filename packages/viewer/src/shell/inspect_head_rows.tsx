/**
 * The Details rows of Inspect's head, in the order of the shell design:
 * Path, whose folder segments are breadcrumbs, Source, Story and Storybook
 * of a stories entry, the address that a screen declares, Moved from,
 * Schemes, Changed views, Location, Variant of, Tags, Related docs and Used
 * by. The index gives every row at once, apart from Related docs, which
 * waits for the entry's text. `@mokly/ui/metadata-row` draws the rows.
 */

import type { DetailMetadata } from "@mokly/model";
import {
  MetadataCode,
  MetadataPath,
  MetadataRow,
  type MetadataPathSegment,
} from "@mokly/ui/metadata-row";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueScreen,
} from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import type { CatalogueCrumb } from "./crumbs.js";
import {
  ChangedViewsRow,
  RelatedDocChips,
  TagChips,
  UsedByChips,
  VariantOfChip,
} from "./details_rows.js";
import { useShellStore, type ShellStore } from "./store_context.js";
import { StoryRows } from "./story_rows.js";
import { SCHEME_LABELS, type ChangedView } from "./view_marks.js";

/** The schemes a screen renders in, named for the reader. */
function schemeNames(screen: ShellCatalogueScreen): string {
  return screen.colorSchemes.map((scheme) => SCHEME_LABELS[scheme]).join(", ");
}

/**
 * The segments of an entry's path, each folder segment with the crumb of its
 * folder, which the crumb trail holds in the same order: a link to the
 * folder's own page, or a reveal of its row. A screen variant's last crumb
 * links its parent's segment to the parent's page.
 */
function pathSegments(
  path: string,
  crumbs: readonly CatalogueCrumb[],
  store: ShellStore,
): MetadataPathSegment[] {
  return path.split("/").map((text, index, segments) => {
    const crumb = index < segments.length - 1 ? crumbs[index] : undefined;
    if (crumb?.href) return { href: crumb.href, text };
    const revealed = crumb?.folder;
    return revealed
      ? {
          folder: revealed.path,
          onReveal: () => store.revealFolder(revealed.section, revealed.path),
          text,
        }
      : { text };
  });
}

/** The Details rows of an entry, from its path on. */
export function EntryDetailRows({
  catalogue,
  changedViews,
  crumbs,
  entry,
  text,
}: {
  catalogue: Catalogue;
  changedViews: readonly ChangedView[] | undefined;
  /** The crumbs of the entry's folders, as its head gives them. */
  crumbs: readonly CatalogueCrumb[];
  entry: ShellCatalogueRoutedEntry;
  /** The entry's text, once every route detail arrived. */
  text: DetailMetadata | undefined;
}) {
  const store = useShellStore();
  const removed = catalogue.removedEntries.find(
    (record) => record.entry.path === entry.path,
  );
  const movedFrom = removed
    ? undefined
    : branchPoints(catalogue).previousPath(entry);
  const relatedDocs = text?.relatedDocs ?? [];
  return (
    <>
      <MetadataRow label="Path" mark="data-inspect-path">
        <MetadataPath segments={pathSegments(entry.path, crumbs, store)} />
      </MetadataRow>
      <MetadataRow label="Source">
        <MetadataCode>{entry.details.sourcePath}</MetadataCode>
      </MetadataRow>
      <StoryRows entry={entry} removed={removed !== undefined} />
      {entry.kind === "screen" && entry.address ? (
        <MetadataRow label="Address" mark="data-inspect-address">
          <MetadataCode>{entry.address}</MetadataCode>
        </MetadataRow>
      ) : null}
      {movedFrom ? (
        <MetadataRow label="Moved from">
          <MetadataCode>{movedFrom}</MetadataCode>
        </MetadataRow>
      ) : null}
      {entry.kind === "screen" && catalogue.hasDarkFragments ? (
        <MetadataRow label="Schemes">{schemeNames(entry)}</MetadataRow>
      ) : null}
      {entry.kind === "screen" || entry.kind === "component" ? (
        <ChangedViewsRow views={changedViews ?? []} />
      ) : null}
      {removed?.folderTitles.length ? (
        <MetadataRow label="Location">
          {removed.folderTitles.join(" › ")}
        </MetadataRow>
      ) : null}
      <VariantOfChip catalogue={catalogue} entry={entry} />
      <TagChips values={entry.tags} />
      {relatedDocs.length > 0 ? (
        <MetadataRow label="Related docs">
          <RelatedDocChips
            catalogue={catalogue}
            removed={removed !== undefined}
            values={relatedDocs}
          />
        </MetadataRow>
      ) : null}
      {entry.kind === "screen" ? (
        <UsedByChips catalogue={catalogue} useCasePaths={entry.useCasePaths} />
      ) : null}
    </>
  );
}
