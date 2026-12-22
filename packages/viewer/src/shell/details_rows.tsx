/**
 * The Details rows of the entry's head that read the catalogue: the views a
 * classification marked changed, the tags, the use cases a screen belongs to,
 * and the parent of a variant. These containers resolve
 * the entries and their addresses, and `@mokly/ui/metadata-row` renders the
 * rows and their chips.
 */

import { EntryChip, MetadataChips, MetadataRow } from "@mokly/ui/metadata-row";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueUseCase,
} from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import { TagChip } from "./tags.js";
import { changedViewsLabel, type ChangedView } from "./view_marks.js";

/**
 * The views a ready classification marked changed. The row is always present
 * so a background evidence refresh can name new views without rebuilding the
 * inspector, and stays hidden while there is nothing to name.
 */
export function ChangedViewsRow(props: { views: readonly ChangedView[] }) {
  const label = changedViewsLabel(props.views);
  return (
    <MetadataRow
      hidden={label === ""}
      label="Changed views"
      mark="data-workspace-changed-views"
      valueMark="data-workspace-changed-views-value"
    >
      {label}
    </MetadataRow>
  );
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

/** The use cases whose ordered steps include this screen. */
export function UsedByChips(props: {
  catalogue: Catalogue;
  useCasePaths: readonly string[];
}) {
  const useCases = props.useCasePaths
    .map((id) => props.catalogue.byPath.get(id))
    .filter(
      (entry): entry is ShellCatalogueUseCase =>
        entry !== undefined && entry.kind === "use-case",
    );
  if (useCases.length === 0) {
    return null;
  }
  return (
    <MetadataRow label="Used by">
      <MetadataChips>
        {useCases.map((useCase) => (
          <EntryChip
            href={viewHref(useCase.path)}
            key={useCase.path}
            kind="use-case"
            title={useCase.title}
          />
        ))}
      </MetadataChips>
    </MetadataRow>
  );
}

/**
 * The parent a variant belongs to, resolved for current and removed entries.
 * A removed variant's former parent without an eligible destination is its
 * stored title, as plain text.
 */
export function VariantOfChip(props: {
  catalogue: Catalogue;
  entry: ShellCatalogueRoutedEntry;
}) {
  const parent = branchPoints(props.catalogue).parentOf(props.entry);
  if (parent === undefined) return null;
  if (parent.source === "title")
    return (
      <MetadataRow label="Variant of" mark="data-inspect-variant-of">
        {parent.title}
      </MetadataRow>
    );
  return (
    <MetadataRow label="Variant of" mark="data-inspect-variant-of">
      <MetadataChips>
        <EntryChip
          href={entryHref(props.catalogue, parent.entry)}
          kind={parent.entry.kind === "component" ? "component" : "screen"}
          title={parent.entry.title}
        />
      </MetadataChips>
    </MetadataRow>
  );
}

function entryHref(
  catalogue: Catalogue,
  entry: ShellCatalogueRoutedEntry,
): string {
  const snapshotId = catalogue.removedEntries.find(
    ({ entry: candidate }) => candidate.path === entry.path,
  )?.snapshotId;
  return `${viewHref(entry.path)}${
    snapshotId ? `?snapshot=${snapshotId}` : ""
  }`;
}
