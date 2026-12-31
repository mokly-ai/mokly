import assert from "node:assert/strict";
import { test } from "node:test";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { publicWorkspace } from "../src/shell/public_workspace.js";

import {
  heldFiles,
  decodedDetailFixtures,
  rawIndexFixture,
  shellModelFixture,
} from "./catalogue_reader_fixture.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";

test("a removed component variant keeps its own workspace lists", () => {
  const snapshotId = "f".repeat(64);
  const rawIndex = rawIndexFixture();
  const rawDetails = decodedDetailFixtures();
  const historical = Object.values(rawDetails.removed)[0]!;
  const variant = rawIndex.components.find(
    (entry) => entry.path === "components/action/default",
  )!;
  assert.ok("variantOf" in variant);
  const removedVariant = {
    ...structuredClone(variant),
    path: "components/action/retired",
    detailId: historical.detailId,
    title: "Retired Action",
    changes: { status: "ready", kind: "removed", included: true } as const,
    views: variant.views.map(({ viewport, colorScheme, comparison }) => ({
      viewport,
      colorScheme,
      comparison,
    })),
  };
  rawIndex.removedEntries = [
    ...rawIndex.removedEntries,
    {
      entry: removedVariant,
      folderTitles: ["Components"],
      parentTitle: "Action",
      snapshotId,
    },
  ];
  assert.ok(historical.detailId);
  const removedDetail = structuredClone(rawDetails.current[variant.path]!);
  const parent = rawDetails.current[variant.variantOf]!;
  const { propSchema, controls, controlOrder } = parent;
  Object.assign(removedDetail, { propSchema, controls, controlOrder });
  delete removedDetail.revision;
  delete removedDetail.before;
  removedDetail.entry = {
    kind: "component",
    path: "components/action/retired",
    snapshotId,
  };
  removedDetail.detailId = historical.detailId;
  removedDetail.workspace = {
    ...removedDetail.workspace!,
    usedBy: [
      {
        entryPath: "product/browse/home",
        entryKind: "screen",
        title: "Historical consumer",
        viewport: "mobile",
        colorScheme: "light",
        instanceKey: "b".repeat(64),
        direct: true,
        removed: false,
        comparisonEligible: false,
        instances: 1,
        views: 2,
      },
    ],
    affected: [],
  };
  rawDetails.removed[snapshotId] = removedDetail;
  const index = readCatalogueIndex(rawIndex);
  const model = shellModelFixture(
    index,
    heldFiles(fixtureDetailFiles(index, rawDetails)),
  );
  const historicalCatalogue = createCatalogue(model);
  const entry = historicalCatalogue.byPath.get("components/action/retired");
  assert.ok(entry?.kind === "component");
  const data = publicWorkspace(historicalCatalogue, model, entry);
  assert.deepEqual(
    data.usedBy.map((row) => row.title),
    ["Historical consumer"],
  );
});
