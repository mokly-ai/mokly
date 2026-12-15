/**
 * Details follow the designs' order (component workspace design contract):
 * the branch point and a moved entry's earlier side, then one sentence per
 * reason, the stylesheets, the paired prop values, and the changed
 * components used here.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { examinedFiles } from "../../../tests/helpers/evidence_card_markup.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { publicWorkspace } from "../src/shell/public_workspace.js";
import { WorkspaceEvidence } from "../src/shell/workspace_evidence.js";

import { shellModelFixture } from "./catalogue_reader_fixture.js";

/** The moved fixture screen, whose detail examined and excluded a stylesheet. */
const MOVED = "product/browse/details";

test("Details read reasons before the other evidence", () => {
  const model = shellModelFixture();
  const catalogue = createCatalogue(model);
  const entry = catalogue.byPath.get(MOVED);
  assert.ok(entry?.kind === "screen");
  const data = publicWorkspace(
    catalogue,
    model,
    entry,
    true,
    undefined,
    "main",
  );
  const markup = renderToStaticMarkup(
    <WorkspaceEvidence
      data={{
        ...data,
        status: "Changed",
        reasons: [{ kind: "inputs" }, { kind: "material" }],
        relatedComponents: [{ path: "components/action", title: "Action" }],
        inputChanges: [
          {
            instanceId: "footer",
            title: "Action",
            viewport: "desktop",
            colorScheme: "light",
            before: { label: ["string", "Continue"] },
            after: { label: ["string", "Get started"] },
          },
        ],
      }}
      previousPath="product/details"
    />,
  );
  const order = [
    '<p class="mbk-reset">Compared with the branch point on main.</p>',
    '<p class="mbk-reset">The previous version is at ',
    '<p class="mbk-reset">Supplied props or slots changed.</p>',
    '<p class="mbk-reset">Rendered content changed.</p>',
    '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this screen.</p>',
    examinedFiles("mockups/action.css"),
    '<h3 class="mbk-reset">Action · footer · desktop · light</h3>',
    '<p class="mbk-reset">Changed component: <a ',
  ];
  const positions = order.map((fragment) => markup.indexOf(fragment));
  assert.ok(
    positions.every((position) => position >= 0),
    markup,
  );
  assert.deepEqual(
    positions,
    [...positions].sort((left, right) => left - right),
    markup,
  );
});
