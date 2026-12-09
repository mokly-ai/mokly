/**
 * The cloud part of the built catalogue. The root `mokly.config.json` builds
 * the cloud catalogue as one part of a catalogue with other parts, such as
 * the Mokly example catalogue, so the build output holds the entries of every
 * part. The cloud policies hold for the cloud part only. An entry belongs to
 * the part of its source module, so the cloud part is every record whose
 * source module lies below `docs/mockups`.
 */

import { relative, resolve, sep } from "node:path";

import type { CatalogueReadModel, CatalogueRecord } from "@mokly/viewer";

import { catalogueRoot } from "./catalogue-paths";

/** One node of the catalogue tree. */
type CatalogueNode = CatalogueReadModel["tree"][number];

/** The repository path of the cloud part's base folder, with a final slash. */
const cloudPartSources =
  relative(resolve(catalogueRoot, "../.."), catalogueRoot)
    .split(sep)
    .join("/") + "/";

/** Whether one current entry record belongs to the cloud part. */
export function inCloudPart(record: CatalogueRecord): boolean {
  return record.details.sourcePath.startsWith(cloudPartSources);
}

/** Every current entry record of one read model. */
function records(model: CatalogueReadModel): CatalogueRecord[] {
  return [
    ...model.components,
    ...model.documents,
    ...model.pages,
    ...model.screens,
    ...model.useCases,
  ];
}

/** The paths of the entries of every other part of one read model. */
export function otherPartPaths(model: CatalogueReadModel): string[] {
  return records(model)
    .filter((record) => !inCloudPart(record))
    .map((record) => record.path);
}

/**
 * The tree without the nodes of other parts' entries. A folder stays while it
 * holds a kept node or its index entry is kept.
 */
function prune(
  nodes: readonly CatalogueNode[],
  kept: ReadonlySet<string>,
): CatalogueNode[] {
  return nodes.flatMap((node): CatalogueNode[] => {
    const children = node.children && prune(node.children, kept);
    if (node.kind === "entry")
      return kept.has(node.path)
        ? [children ? { ...node, children } : { ...node }]
        : [];
    const index = node.index !== undefined && kept.has(node.index);
    return children?.length || index
      ? [{ ...node, children: children ?? [] }]
      : [];
  });
}

/** One read model with only the entries and the tree of the cloud part. */
export function cloudPart(model: CatalogueReadModel): CatalogueReadModel {
  const kept = new Set(
    records(model)
      .filter(inCloudPart)
      .map((record) => record.path),
  );
  return {
    ...model,
    tree: prune(model.tree, kept),
    components: model.components.filter(inCloudPart),
    documents: model.documents.filter(inCloudPart),
    pages: model.pages.filter(inCloudPart),
    screens: model.screens.filter(inCloudPart),
    useCases: model.useCases.filter(inCloudPart),
  };
}
