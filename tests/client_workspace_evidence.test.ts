import assert from "node:assert/strict";
import test from "node:test";

import type { WorkspaceData } from "../packages/viewer/dist/shell/workspace_data.js";

import {
  changedFileList,
  evidenceCard,
  examinedFiles,
} from "./helpers/evidence_card_markup.js";
import {
  entry,
  record,
  renderEvidence,
  view,
} from "./helpers/workspace_evidence.js";

const SHARED = "static/shared.css";
const TOKENS = "static/tokens.css";

test("the inspector lists changed files, applying styles, then exclusions", () => {
  const reasons = [
    { kind: "dependency", path: SHARED },
    { kind: "material" },
  ] as const;
  const home = entry("screen", "home", reasons, [
    view("mobile", "changed", [record(SHARED, ".auth")]),
    view("desktop", "unchanged", [record(TOKENS, "", "excluded")]),
  ]);
  const markup = renderEvidence(
    {
      status: "Changed",
      components: [],
      comparisonEligible: true,
      comparisons: true,
      entry: {
        path: "home",
        kind: "screen",
        route: "home/index.html",
        views: [],
      },
      inputChanges: [],
      // The routed detail's direct reasons reach Details with the record.
      reasons,
      relatedComponents: [],
      usedBy: [],
      affected: [],
      removed: false,
      variants: [],
      views: [],
    } as unknown as WorkspaceData,
    undefined,
    home,
  );

  // The fold's head counts the changed file, without the excluded one.
  const headEnd = markup.indexOf("</summary>");
  const details = markup.slice(headEnd + "</summary>".length);
  assert.match(
    markup.slice(0, headEnd),
    /Comparison details <span[^>]*>1 file<\/span>$/,
  );
  assert.equal(
    details,
    '<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence="">' +
      '<p class="mbk-reset">Rendered content changed.</p>' +
      '<p class="mbk-reset">Changes to these files may affect this screen:</p>' +
      changedFileList(
        evidenceCard(SHARED, {
          open: true,
          count: 1,
          outcomes: [["Changed styles that apply to this screen:", [".auth"]]],
        }),
      ) +
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this screen.</p>' +
      examinedFiles(TOKENS) +
      "</section></details>",
  );
});

test("the terminal line names the screen or the variant it compared", () => {
  const unmodified = {
    status: "Unmodified",
    components: [],
    comparisonEligible: false,
    comparisons: true,
    inputChanges: [],
    relatedComponents: [],
    usedBy: [],
    affected: [],
    removed: false,
    variants: [],
    views: [],
  };

  const screen = renderEvidence({
    ...unmodified,
    entry: {
      path: "home",
      kind: "screen",
      route: "home/index.html",
      views: [],
    },
  } as unknown as WorkspaceData);
  assert.match(
    screen,
    /<p class="mbk-reset">No changes to this screen\.<\/p><\/section><\/details>$/,
  );

  const component = renderEvidence(
    {
      ...unmodified,
      entry: {
        path: "badge",
        kind: "component",
        route: "badge/index.html",
        views: [],
      },
    } as unknown as WorkspaceData,
    "default",
  );
  assert.match(
    component,
    /<p class="mbk-reset">No changes to this variant\.<\/p><\/section><\/details>$/,
  );
});
