import assert from "node:assert/strict";
import test from "node:test";

import type { RuleEvidence } from "../packages/model/dist/index.js";
import { entryWording } from "../packages/viewer/dist/shell/entry_wording.js";

import { cssReason, cssRule } from "./helpers/css_evidence.js";
import {
  changedFileList,
  evidenceCard,
  evidenceFilePaths,
  evidenceSelectorTexts,
} from "./helpers/evidence_card_markup.js";
import {
  RULES,
  componentWorkspace,
  evidence,
  render,
  savedViews,
  screenEntry,
  screenWorkspace,
  view,
} from "./helpers/stylesheet_evidence_workspace.js";

const action = { kind: "component", path: "action" } as const;
/** One review v8 rule record of the changed stylesheet. */
const rule = (
  selector: string,
  owner: RuleEvidence["owner"] = { kind: "entry" },
  status: RuleEvidence["status"] = "matched",
): RuleEvidence => ({ stylesheet: RULES, selector, status, owner });
/** `.heading` also matches outside the changed component it styles. */
const outsideRules = [
  rule(".action", action),
  rule(".heading", action),
  rule(".heading"),
];
const componentRules = [rule(".action", action)];

test("a screen's changed file holds its outside sentence and styles", () => {
  const data = screenWorkspace([evidence("mobile", "light", outsideRules)]);
  const markup = render(data);
  assert.ok(
    markup.includes(
      `<p class="mbk-reset">Changes to these files may affect this screen:</p>` +
        changedFileList(
          evidenceCard(RULES, {
            open: true,
            count: 1,
            outcomes: [
              [
                "These changed styles also apply outside the changed components on this screen:",
                [".heading"],
              ],
            ],
          }),
        ),
    ),
    markup,
  );
  assert.doesNotMatch(markup, />\.action</);
  assert.ok(!evidenceSelectorTexts(markup).includes(".action"));
  assert.doesNotMatch(markup, /selector:/);
});

test("a component's own page keeps its matched-component sentence", () => {
  const data = componentWorkspace("Changed", componentRules);
  const markup = render(data, "action/default");
  assert.ok(
    markup.includes(
      `<p class="mbk-reset">Changes to these files may affect this component:</p>` +
        changedFileList(
          evidenceCard(RULES, {
            open: true,
            count: 1,
            outcomes: [
              ["Changed styles that apply to this component:", [".action"]],
            ],
          }),
        ),
    ),
    markup,
  );
});

test("paths and selectors render as text, including generated bundle paths", () => {
  const bundle = "mockups/mokly-generated/styles/entries/a&b.mockup.tsx.css";
  const odd = cssRule({
    selectors: ['[aria-label="<tip>"]'],
    pageSelectors: ['[aria-label="<tip>"]'],
  });
  const data = screenWorkspace([]);
  data.resourceEvidence = [
    {
      viewport: "mobile",
      colorScheme: "light",
      reasons: [cssReason(bundle, [odd])],
    },
  ];
  const markup = render(data);
  assert.ok(
    markup.includes(
      evidenceCard(bundle, {
        open: true,
        count: 1,
        outcomes: [
          [
            "Changed styles that apply to this screen:",
            ['[aria-label="<tip>"]'],
          ],
        ],
      }),
    ),
    markup,
  );
});

test("classification and a loaded comparison merge into one file and one paragraph", () => {
  const data = screenWorkspace([evidence("mobile", "light", outsideRules)]);
  data.reasons = [{ kind: "dependency", path: RULES }];
  data.compared = screenEntry([view("mobile", "light", outsideRules)]);
  const markup = render(data, undefined, true);
  assert.deepEqual(evidenceFilePaths(markup), [RULES]);
  assert.ok(
    markup.includes(
      evidenceCard(RULES, {
        open: true,
        count: 1,
        outcomes: [
          [
            "These changed styles also apply outside the changed components on this screen:",
            [".heading"],
          ],
        ],
      }),
    ),
    markup,
  );
  assert.equal(
    markup.split(
      "These changed styles also apply outside the changed components on this screen:",
    ).length - 1,
    1,
  );
  assert.deepEqual(evidenceSelectorTexts(markup), [".heading"]);
});

test("Details read the same facts whatever viewport or scheme is shown", () => {
  const data = screenWorkspace([
    evidence("mobile", "light", outsideRules),
    evidence("desktop", "dark", [
      rule(".tone", { kind: "entry" }, "unresolved"),
    ]),
  ]);
  const markup = render(data);
  assert.ok(
    markup.includes(
      evidenceCard(RULES, {
        open: true,
        count: 2,
        outcomes: [
          [
            "These changed styles also apply outside the changed components on this screen:",
            [".heading"],
          ],
          [
            "This change can apply anywhere on the screen, so the screen stays in Changes:",
            [".tone"],
          ],
        ],
      }),
    ),
    markup,
  );
});

test("a consuming component shows its live view evidence before any comparison loads", () => {
  const data = componentWorkspace("Unmodified", componentRules, "toolbar");
  data.included = false;
  data.relatedComponents = [{ path: "action", title: "Action" }];
  data.variants = savedViews("toolbar/default", "Unmodified");
  const markup = render(data, "toolbar/default");
  assert.ok(
    markup.includes(
      evidenceCard(RULES, {
        open: true,
        count: 1,
        outcomes: [
          ["Changed styles that apply to this component:", [".action"]],
        ],
      }),
    ),
    markup,
  );
  assert.ok(
    markup.endsWith(
      `<p class="mbk-reset">Changed components that this variant uses affect its preview.</p></section></details>`,
    ),
    markup,
  );
  assert.doesNotMatch(markup, /No changes to this variant\./);
});

test("the shared-component pane headings use the settled wording", () => {
  assert.equal(
    entryWording("screen").componentsChanged,
    "Components this screen uses changed",
  );
  assert.equal(
    entryWording("component").componentsChanged,
    "Components this variant uses changed",
  );
});

test("a parent route closes with the selected saved view's own status", () => {
  const data = componentWorkspace("Unmodified", [rule(".frame")]);
  data.variants = savedViews("action/default", "Changed");
  const markup = render(data, "action/default");
  assert.ok(
    markup.includes(
      evidenceCard(RULES, {
        open: true,
        count: 1,
        outcomes: [["Changed styles that apply to this variant:", [".frame"]]],
      }),
    ),
    markup,
  );
  assert.doesNotMatch(markup, /No changes to this variant\./);
  assert.doesNotMatch(markup, /Shared component changes/);
});
