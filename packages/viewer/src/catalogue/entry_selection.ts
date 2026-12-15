/** Exact current or historical entry resolution for public selection. */

import type { CatalogueRecord } from "@mokly/model";

interface CatalogueIdentity {
  path: string;
  kind: CatalogueRecord["kind"];
  /** The branch-point path of a current entry the move contract paired. */
  previousPath?: string;
}

interface CurrentCatalogueIndex {
  screens: readonly CatalogueIdentity[];
  pages: readonly CatalogueIdentity[];
  documents: readonly CatalogueIdentity[];
  useCases: readonly CatalogueIdentity[];
  components: readonly CatalogueIdentity[];
}

interface CatalogueIndex extends CurrentCatalogueIndex {
  removedEntries: readonly { entry: CatalogueIdentity; snapshotId?: string }[];
}

type CurrentEntry<Index extends CurrentCatalogueIndex> =
  Index[keyof CurrentCatalogueIndex][number];

type IndexEntry<Index extends CatalogueIndex> =
  CurrentEntry<Index> | Index["removedEntries"][number]["entry"];

type ComponentVariant<Entry extends CatalogueIdentity> = Extract<
  Entry,
  { kind: "component" }
> & { variantOf: string };
type ComponentParent<Entry extends CatalogueIdentity> = Exclude<
  Extract<Entry, { kind: "component" }>,
  { variantOf: string }
>;

export interface ResolvedCatalogueEntry<
  Entry extends CatalogueIdentity = CatalogueRecord,
> {
  entry: Entry;
  snapshotId?: string;
}

/** Current routed entries in public model order. */
export function currentCatalogueEntries<Index extends CurrentCatalogueIndex>(
  model: Index,
): readonly CurrentEntry<Index>[] {
  return [
    ...model.screens,
    ...model.pages,
    ...model.documents,
    ...model.useCases,
    ...model.components,
  ];
}

/**
 * The component parent a path names: a current or removed parent at that path,
 * or else the current parent a move paired with that previous path.
 */
function catalogueComponentParent<Index extends CatalogueIndex>(
  model: Index,
  componentId: string,
): ComponentParent<IndexEntry<Index>> | undefined {
  const entries: IndexEntry<Index>[] = [
    ...model.components,
    ...model.removedEntries.map(({ entry }) => entry),
  ];
  const parents = entries.filter(
    (entry): entry is ComponentParent<IndexEntry<Index>> =>
      entry.kind === "component" && !("variantOf" in entry),
  );
  return (
    parents.find((entry) => entry.path === componentId) ??
    parents.find((entry) => entry.previousPath === componentId)
  );
}

/**
 * Component variants in current order followed by retained removed variants.
 * A moved parent also keeps the variants removed at its previous path, under
 * either of its paths.
 */
export function catalogueComponentVariants<Index extends CatalogueIndex>(
  model: Index,
  componentId: string,
): readonly ComponentVariant<IndexEntry<Index>>[] {
  const parent = catalogueComponentParent(model, componentId);
  const paths = new Set([componentId, parent?.path, parent?.previousPath]);
  const entries: IndexEntry<Index>[] = [
    ...model.components,
    ...model.removedEntries.map(({ entry }) => entry),
  ];
  return entries.filter(
    (entry): entry is ComponentVariant<IndexEntry<Index>> =>
      entry.kind === "component" &&
      "variantOf" in entry &&
      typeof entry.variantOf === "string" &&
      paths.has(entry.variantOf),
  );
}

/** Resolve the complete public selection; explicit snapshots never downgrade. */
export function resolveCatalogueSelection<Index extends CatalogueIndex>(
  model: Index,
  entryId: string,
  snapshotId?: string,
): ResolvedCatalogueEntry<IndexEntry<Index>> | undefined {
  if (snapshotId !== undefined) {
    const historical = model.removedEntries.find(
      (record) =>
        record.entry.path === entryId && record.snapshotId === snapshotId,
    );
    return historical ? { entry: historical.entry, snapshotId } : undefined;
  }
  const current = currentCatalogueEntries(model).find(
    (entry) => entry.path === entryId,
  );
  if (current) return { entry: current };
  const historical = model.removedEntries.filter(
    (record) => record.entry.path === entryId,
  );
  if (historical.length !== 1) return undefined;
  const [record] = historical;
  if (!record) return undefined;
  return {
    entry: record.entry,
    ...(record.snapshotId ? { snapshotId: record.snapshotId } : {}),
  };
}

/** Resolve one path address with a kind constraint, inferring its published snapshot when unique. */
export function resolveCatalogueEntry<Index extends CatalogueIndex>(
  model: Index,
  identity: { path: string; kind: IndexEntry<Index>["kind"] },
  snapshotId?: string,
): ResolvedCatalogueEntry<IndexEntry<Index>> | undefined {
  const selected = resolveCatalogueSelection(model, identity.path, snapshotId);
  return selected?.entry.kind === identity.kind ? selected : undefined;
}
