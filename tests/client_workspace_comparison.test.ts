import assert from "node:assert/strict";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type {
  EntryChangeReason,
  ResourceEvidence,
  RuleEvidence,
} from "../packages/model/dist/index.js";
import type {
  ComparedEntry,
  ReviewView,
} from "../packages/viewer/dist/review/types.js";
import { viewEvidenceReasons } from "../packages/viewer/dist/review/view_evidence.js";
import type { WorkspaceData } from "../packages/viewer/dist/shell/workspace_data.js";
import { WorkspaceEvidence } from "../packages/viewer/dist/shell/workspace_evidence.js";

import {
  changedFileList,
  evidenceCard,
  evidenceFilePaths,
  evidenceSelectorTexts,
  examinedFiles,
} from "./helpers/evidence_card_markup.js";

const SHARED = "static/shared.css";
const UNUSED = "static/unused.css";
const page = { kind: "entry" } as const;
const rule = (
  stylesheet: string,
  selector: string,
  status: RuleEvidence["status"] = "matched",
): RuleEvidence => ({ stylesheet, selector, status, owner: page });
const resource = (path: string): ResourceEvidence => ({ path, owner: page });
const dependency = (path: string): EntryChangeReason => ({
  kind: "dependency",
  path,
});

test("loaded comparison details merge with classification, deduplicate selectors and suppress retained exclusions", () => {
  const data = workspace();
  data.resourceEvidence = [
    {
      viewport: "mobile",
      colorScheme: "light",
      ...viewEvidenceReasons({
        rules: [rule(SHARED, ".auth"), rule(UNUSED, "", "excluded")],
        resources: [],
      }),
    },
  ];
  data.reasons = [dependency(SHARED), dependency(UNUSED)];
  data.compared = compared(data.reasons, {
    ignoredIds: ["chrome"],
    rules: [
      rule(SHARED, ".auth"),
      rule(SHARED, ".global", "unresolved"),
      rule(UNUSED, ".saved"),
    ],
  });
  const markup = renderEvidence(data, true);
  assert.ok(
    markup.includes(
      changedFileList(
        evidenceCard(SHARED, {
          open: false,
          count: 2,
          outcomes: [
            ["Changed styles that apply to this screen:", [".auth"]],
            [
              "This change can apply anywhere on the screen, so the screen stays in Changes:",
              [".global"],
            ],
          ],
        }),
        evidenceCard(UNUSED, {
          open: false,
          count: 1,
          outcomes: [["Changed styles that apply to this screen:", [".saved"]]],
        }),
      ),
    ),
    markup,
  );
  assert.deepEqual(evidenceFilePaths(markup), [SHARED, UNUSED]);
  assert.deepEqual(evidenceSelectorTexts(markup), [
    ".auth",
    ".global",
    ".saved",
  ]);
  assert.match(markup, /Excluded content: chrome/);
  assert.doesNotMatch(
    markup,
    /Examined and excluded|mbk-evidence-excluded|Shared component changes/,
  );
  assert.equal(
    markup.split('<h3 class="mbk-reset">Comparison details</h3>').length - 1,
    1,
  );
  assert.equal(renderEvidence(data, true), markup);
});

test("loaded view resources remain visible without classification", () => {
  const data = workspace();
  delete data.status;
  data.compared = compared([dependency("static/loaded.svg")], {
    resources: [resource("static/loaded.svg")],
  });
  const markup = renderEvidence(data, true);
  assert.doesNotMatch(markup, / hidden=/);
  assert.ok(markup.includes(evidenceCard("static/loaded.svg")), markup);
  assert.doesNotMatch(markup, /Shared component changes/);
});

test("compared views add evidence only once the routed entry's comparison loads", () => {
  const data = workspace();
  const logo = "static/logo.svg";
  data.compared = compared([dependency(logo)], {
    resources: [resource(logo)],
  });
  const current = renderEvidence(data);
  assert.doesNotMatch(current, /static\/logo\.svg/);
  assert.ok(!evidenceFilePaths(current).includes(logo), current);
  const loaded = renderEvidence(data, true);
  assert.ok(loaded.includes(evidenceCard(logo)), loaded);
  delete data.compared;
  const missing = renderEvidence(data, true);
  assert.doesNotMatch(missing, /static\/logo\.svg/);
  assert.ok(!evidenceFilePaths(missing).includes(logo), missing);
});

test("workspace evidence keeps excluded stylesheets separate", () => {
  const data = workspace();
  data.status = "Unmodified";
  data.resourceEvidence = (["mobile", "desktop"] as const).map((viewport) => ({
    viewport,
    colorScheme: "light",
    ...viewEvidenceReasons({
      rules: [rule(UNUSED, "", "excluded")],
      resources: [],
    }),
  }));
  data.compared = compared([], { state: "unchanged" }, ["mobile", "desktop"]);

  const markup = renderEvidence(data, true);
  assert.doesNotMatch(
    markup,
    /Changes to these files may affect this screen:|mbk-evidence-files/,
  );
  assert.ok(markup.includes(examinedFiles(UNUSED)), markup);
  assert.doesNotMatch(markup, /Changed styles that apply to this screen/);
});

test("loaded evidence lists a resource that several views keep once", () => {
  const beta = "static/beta.svg";
  const data = workspace();
  data.compared = compared(
    [dependency(beta)],
    { resources: [resource(beta)] },
    ["mobile", "desktop"],
  );
  const markup = renderEvidence(data, true);

  assert.ok(
    markup.includes(
      '<p class="mbk-reset">Changes to these files may affect this screen:</p>' +
        changedFileList(evidenceCard(beta)),
    ),
    markup,
  );
  assert.deepEqual(evidenceFilePaths(markup), [beta]);
});

function renderEvidence(data: WorkspaceData, loaded = false): string {
  return renderToStaticMarkup(
    createElement(WorkspaceEvidence, { compared: loaded, data }),
  );
}

/** The routed screen `home`'s comparison facts, whose light views share one record shape. */
function compared(
  reasons: readonly EntryChangeReason[],
  shape: Partial<ReviewView> = {},
  viewports: readonly ("mobile" | "desktop")[] = ["mobile"],
): ComparedEntry {
  const views = viewports.map((viewport): ReviewView => ({
    ignoredIds: [],
    ...structuredClone(shape),
    viewport,
    colorScheme: "light",
    state: shape.state ?? "changed",
  }));
  return { path: "home", basePath: "home", reasons, views };
}

function workspace(): WorkspaceData {
  return {
    base: "main",
    changedViews: { home: [] },
    viewStates: {},
    status: "Changed",
    comparisons: true,
    comparisonEligible: true,
    affectedComparison: false,
    entry: {
      colorSchemes: ["light"],
      path: "home",
      kind: "screen",
      title: "Home",
      details: {
        sourcePath: "entries/home.mockup.tsx",
        status: "ready",
        value: { description: "Home", relatedDocs: [] },
      },
      detailId: "a".repeat(64),
      changes: { status: "ready", kind: "changed", included: true },
      tags: [],
      props: {
        status: "ready",
        value: {
          propSchema: { type: "object", additionalProperties: false },
          props: {},
          controls: {},
          controlOrder: [],
        },
      },
      views: [],
      useCasePaths: [],
    },
    components: [],
    views: [],
    variants: [],
    usedBy: [],
    affected: [],
    removed: false,
    relatedComponents: [],
    inputChanges: [],
  };
}
