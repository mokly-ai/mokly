/**
 * The Details rows of the entry's head that read the catalogue: the related
 * docs and the tags. These containers resolve the entries and their
 * addresses, and `@mokly/ui/metadata-row` renders the rows and their chips.
 */

import { parseLogicalTarget } from "@mokly/model";
import {
  MetadataChips,
  MetadataCode,
  MetadataLink,
  MetadataRow,
} from "@mokly/ui/metadata-row";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import { TagChip } from "./tags.js";

/**
 * The docs an entry names. A `mock:<path>` reference to a current document
 * links to that document, labelled with its title; any other value is the
 * repository label the catalogue published.
 */
export function RelatedDocChips(props: {
  catalogue: Catalogue;
  removed: boolean;
  values: readonly string[];
}) {
  return (
    <MetadataChips>
      {props.values.map((value) => {
        const document = props.removed
          ? undefined
          : relatedDocument(props.catalogue, value);
        return document ? (
          <MetadataLink href={viewHref(document.path)} key={value}>
            {document.title}
          </MetadataLink>
        ) : (
          <MetadataCode key={value}>{value}</MetadataCode>
        );
      })}
    </MetadataChips>
  );
}

/**
 * The current document a related-doc value names, if it names one: a public
 * `mock:<path>` reference, or the repository source path the catalogue index
 * keeps.
 */
function relatedDocument(
  catalogue: Catalogue,
  value: string,
): ShellCatalogueRoutedEntry | undefined {
  const target = parseLogicalTarget(value);
  const current = (entry: ShellCatalogueRoutedEntry | undefined) =>
    entry?.kind === "document" &&
    !catalogue.removedEntries.some(({ entry: removed }) => removed === entry)
      ? entry
      : undefined;
  if (target) return current(catalogue.byPath.get(target.path));
  for (const entry of catalogue.byPath.values())
    if (entry.details.sourcePath === value && current(entry)) return entry;
  return undefined;
}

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
