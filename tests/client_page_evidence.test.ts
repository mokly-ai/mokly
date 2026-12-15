import assert from "node:assert/strict";
import test from "node:test";

import { entryWording } from "../packages/viewer/dist/shell/entry_wording.js";
import { stylesheetEvidence } from "../packages/viewer/dist/shell/workspace_stylesheet_evidence.js";

import { cssReason, cssRule } from "./helpers/css_evidence.js";

const ACTIONS = "mockups/actions.css";
const HANDBOOK = "mockups/handbook.css";
const PAGE = { kind: "page" } as const;

/** `.action` changes Action on its own pages and also styles the page's link. */
const outsideRule = cssRule({
  ruleKey: "1".repeat(64),
  selectors: [".action"],
  changedComponentPaths: ["action"],
  pageSelectors: [".action"],
});
/** `article h2` styles only the page and changes no component. */
const headingRule = cssRule({
  ruleKey: "2".repeat(64),
  selectors: ["article h2"],
  pageSelectors: ["article h2"],
});
/** A custom property edit that can reach anything on the page. */
const rootRule = cssRule({
  ruleKey: "3".repeat(64),
  status: "unresolved",
  selectors: [":root"],
});

test("a whole-document page names each stylesheet once with the page copy", () => {
  assert.deepEqual(
    stylesheetEvidence(
      [
        cssReason(HANDBOOK, [headingRule, rootRule]),
        cssReason(ACTIONS, [outsideRule]),
      ],
      PAGE,
    ),
    [
      {
        path: ACTIONS,
        outcomes: [
          {
            lead: "These changed styles also apply outside the changed components on this page:",
            selectors: [".action"],
          },
        ],
      },
      {
        path: HANDBOOK,
        outcomes: [
          {
            lead: "Changed styles that apply to this page:",
            selectors: ["article h2"],
          },
          {
            lead: "This change can apply anywhere on the page, so the page stays in Changes:",
            selectors: [":root"],
          },
        ],
      },
    ],
  );
});

test("a page's unnamed change ends with a full stop and names no style", () => {
  const unnamed = cssRule({ status: "unresolved", selectors: [] });
  assert.deepEqual(
    stylesheetEvidence([cssReason(HANDBOOK, [unnamed])], PAGE)[0]?.outcomes,
    [
      {
        lead: "This change can apply anywhere on the page, so the page stays in Changes.",
        selectors: [],
      },
    ],
  );
});

test("the page wording replaces screen with page in every evidence sentence", () => {
  const page = entryWording("page");
  const screen = entryWording("screen");
  assert.equal(page.filesLead, "Changes to these files may affect this page:");
  assert.equal(page.pageStyles, "Changed styles that apply to this page:");
  assert.equal(
    page.pageOutsideStyles,
    "These changed styles also apply outside the changed components on this page:",
  );
  assert.equal(
    page.pageUnresolvedWithSelectors,
    "This change can apply anywhere on the page, so the page stays in Changes:",
  );
  assert.equal(
    page.excludedStylesheet,
    "This stylesheet changed, but none of the changed styles apply to this page.",
  );
  assert.equal(
    page.excludedStylesheets,
    "These stylesheets changed, but none of the changed styles apply to this page.",
  );
  assert.equal(page.noChanges, "No changes to this page.");
  // A page has no usage records, so it has every sentence of a screen except
  // the shared-component sentence.
  for (const key of Object.keys(page) as (keyof typeof page)[]) {
    const value = screen[key];
    if (typeof value === "string")
      assert.equal(page[key], value.replaceAll("screen", "page"), key);
  }
  assert.deepEqual(
    Object.keys(screen).filter((key) => !(key in page)),
    ["sharedImpact"],
  );
});
