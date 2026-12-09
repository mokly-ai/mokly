import assert from "node:assert/strict";
import test from "node:test";

import { parse } from "parse5";

import { linkViolations } from "./helpers/design_rules.js";
import {
  viewRoute,
  type ServedCatalogue,
  type ServedView,
} from "./helpers/served_design.js";

// The link rule of the design links contract over a catalogue that the test
// builds, so no Serve of the example runs.

test("design views reject unmarked external hrefs", () => {
  const anchors = `
    <a href="http://example.test/">HTTP</a>
    <a href="https://example.test/">HTTPS</a>
    <a href="mailto:design@example.test">Email</a>
    <a href="#section">Section</a>
    <a>Placeholder</a>
  `;
  const view = (path: string): ServedView => ({
    path,
    kind: "screen",
    viewport: "desktop",
    colorScheme: "light",
    route: viewRoute(path, "desktop", "light"),
    document: parse(anchors),
  });
  const design = view("design/screen");
  const catalogue: ServedCatalogue = {
    index: {
      schemaVersion: 11,
      identity: { id: "fixture", title: "Link check" },
      deploymentId: "fixture",
      revision: 0,
      changesStatus: "unavailable",
      comparisonUrl: null,
      tree: [],
      screens: [],
      pages: [],
      documents: [],
      useCases: [],
      components: [],
      removedEntries: [],
    },
    details: new Map(),
    views: [design, view("example/screen")],
  };
  assert.deepEqual(linkViolations(catalogue), [
    `${design.route}: "HTTP" has an unmarked href http://example.test/`,
    `${design.route}: "HTTPS" has an unmarked href https://example.test/`,
    `${design.route}: "Email" has an unmarked href mailto:design@example.test`,
  ]);
});
