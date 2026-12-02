/** Keep a test-owned index edit coherent with the fixture's detail files. */

import type { CatalogueReadModel, EntryDetailV5 } from "@mokly/model";

import { entryDetailRequest } from "../src/catalogue/detail_fences.js";

export function browserDetails(
  index: CatalogueReadModel,
  held: Record<string, EntryDetailV5>,
): Record<string, EntryDetailV5> {
  const details = { ...held };
  const entries = [
    ...index.screens,
    ...index.components,
    ...index.pages,
    ...index.documents,
    ...index.useCases,
  ];
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));

  for (const entry of entries) {
    const { path } = entryDetailRequest(entry, true);
    const owner = byPath.get(path);
    const detailId = owner && "detailId" in owner ? owner.detailId : undefined;
    if (detailId === undefined)
      throw new Error(`Missing browser fixture detail id: ${path}`);
    let file = details[path];
    if (!file && entry.kind === "use-case")
      file = {
        schemaVersion: 5,
        identity: index.identity,
        detailId,
        kind: "use-case",
        path,
        revision: index.revision,
        records: { instances: [], slots: [], ranges: [] },
        entries: [
          { path, details: { description: "", relatedDocs: [] }, views: [] },
        ],
      };
    const member = file?.entries.find(({ path }) => path === entry.path);
    if (!file || !member || !("revision" in file))
      throw new Error(`Missing browser fixture detail: ${entry.path}`);
    const views =
      "views" in entry
        ? entry.views.map((view) => {
            const held = member.views.find(
              (candidate) =>
                candidate.viewport === view.viewport &&
                candidate.colorScheme === view.colorScheme,
            );
            if (!held)
              throw new Error(
                `Missing browser fixture view: ${entry.path}/${view.viewport}/${view.colorScheme}`,
              );
            return held;
          })
        : [];
    details[path] = {
      ...file,
      entries: file.entries.map((item) =>
        item === member ? { ...member, views } : item,
      ),
      detailId,
      revision: index.revision,
    };
  }
  return details;
}
