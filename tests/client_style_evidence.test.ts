import assert from "node:assert/strict";
import test from "node:test";

import type {
  ChangeReason,
  ReviewView,
  ViewResourceEvidence,
} from "../packages/viewer/dist/review/types.js";
import {
  excludedStylesheets,
  isStyleOnlyView,
  retainedPaths,
} from "../packages/viewer/dist/shell/workspace_style_evidence.js";
import { stylesheetEvidence } from "../packages/viewer/dist/shell/workspace_stylesheet_evidence.js";

import { fixtureCssAnalysis } from "./helpers/css_evidence.js";
import {
  changedFileList,
  evidenceCard,
  examinedFiles,
} from "./helpers/evidence_card_markup.js";
import { renderScreenStyleEvidence } from "./helpers/workspace_evidence.js";

const SHARED = "mockups/shared.css";

/** A view's presented evidence, as the Details panel receives it. */
type PresentedView = ViewResourceEvidence & {
  ignoredIds: readonly string[];
  state: ReviewView["state"];
};
const TOKENS = "mockups/tokens.css";

test("analysed reasons keep one list per file, so no list mixes two stylesheets", () => {
  const evidence = stylesheetEvidence(
    [
      { kind: "material" },
      { kind: "dependency", path: "mockups/logo.svg" },
      {
        kind: "dependency",
        path: SHARED,
        analysis: fixtureCssAnalysis("matched", ["main a", ".auth"]),
      },
      {
        kind: "dependency",
        path: TOKENS,
        analysis: fixtureCssAnalysis("matched", [".auth"]),
      },
      {
        kind: "dependency",
        path: "mockups/root.css",
        analysis: fixtureCssAnalysis("unresolved", [":root"]),
      },
    ],
    { kind: "screen" },
  );

  const matched = "Changed styles that apply to this screen:";
  assert.deepEqual(evidence, [
    { path: "mockups/logo.svg", outcomes: [] },
    {
      path: "mockups/root.css",
      outcomes: [
        {
          lead: "This change can apply anywhere on the screen, so the screen stays in Changes:",
          selectors: [":root"],
        },
      ],
    },
    {
      path: SHARED,
      outcomes: [{ lead: matched, selectors: [".auth", "main a"] }],
    },
    { path: TOKENS, outcomes: [{ lead: matched, selectors: [".auth"] }] },
  ]);
  assert.deepEqual(stylesheetEvidence([], { kind: "screen" }), []);
});

test("retained paths keep every changed dependency once, in order", () => {
  const reasons: readonly ChangeReason[] = [
    { kind: "screen", screenPath: "home" },
    { kind: "dependency", path: SHARED },
    { kind: "dependency", path: "mockups/logo.svg" },
    { kind: "dependency", path: SHARED },
  ];

  assert.deepEqual(retainedPaths(reasons), [SHARED, "mockups/logo.svg"]);
  assert.deepEqual(retainedPaths(undefined), []);
});

test("a stylesheet retained by any view is never also listed as excluded", () => {
  const views: readonly PresentedView[] = [
    {
      colorScheme: "light",
      ignoredIds: [],
      state: "changed",
      viewport: "mobile",
      reasons: [
        {
          kind: "dependency",
          path: SHARED,
          analysis: fixtureCssAnalysis("matched", [".auth"]),
        },
      ],
    },
    {
      colorScheme: "dark",
      ignoredIds: [],
      state: "unchanged",
      viewport: "mobile",
      excludedResources: [
        { path: SHARED, reason: "no-matching-rule" },
        { path: TOKENS, reason: "no-matching-rule" },
      ],
    },
    {
      colorScheme: "light",
      ignoredIds: [],
      state: "unchanged",
      viewport: "desktop",
      excludedResources: [
        { path: "mockups/a.css", reason: "no-matching-rule" },
      ],
    },
  ];

  assert.deepEqual(excludedStylesheets(views, []), ["mockups/a.css", TOKENS]);
  assert.deepEqual(excludedStylesheets(views, [TOKENS]), ["mockups/a.css"]);
  assert.deepEqual(excludedStylesheets([], []), []);
});

test("only a changed view whose every reason names a stylesheet ruled on it reads as styles", () => {
  const base: Pick<ReviewView, "colorScheme" | "ignoredIds" | "viewport"> = {
    colorScheme: "light",
    ignoredIds: [],
    viewport: "mobile",
  };
  const rule = {
    stylesheet: "static/mockups/shared.css",
    selector: ".auth",
    status: "matched",
    owner: { kind: "entry" },
  } as const;
  const changed: ReviewView = { ...base, state: "changed", rules: [rule] };
  const sheet = { kind: "dependency", path: rule.stylesheet } as const;
  const logo = "static/mockups/logo.svg";

  assert.equal(isStyleOnlyView(changed, [sheet]), true);
  assert.equal(
    isStyleOnlyView(
      { ...changed, resources: [{ path: logo, owner: { kind: "entry" } }] },
      [{ kind: "dependency", path: logo }, sheet],
    ),
    false,
  );
  assert.equal(isStyleOnlyView(changed, [sheet, { kind: "material" }]), false);
  assert.equal(isStyleOnlyView({ ...base, state: "changed" }, [sheet]), false);
  assert.equal(
    isStyleOnlyView(
      {
        ...base,
        state: "unchanged",
        rules: [{ ...rule, selector: "", status: "excluded" }],
      },
      [sheet],
    ),
    false,
  );
});

test("matched evidence names the changed files and then the applying styles", () => {
  const markup = renderScreenStyleEvidence({
    reasons: [
      {
        kind: "dependency",
        path: SHARED,
        analysis: fixtureCssAnalysis("matched", [".auth", "main a"]),
      },
    ],
  });

  assert.ok(
    markup.includes(
      '<p class="mbk-reset">Changes to these files may affect this screen:</p>' +
        changedFileList(
          evidenceCard(SHARED, {
            open: true,
            count: 2,
            outcomes: [
              [
                "Changed styles that apply to this screen:",
                [".auth", ["main", " ", "a"]],
              ],
            ],
          }),
        ),
    ),
  );
});

test("unresolved evidence says the change can apply anywhere", () => {
  const markup = renderScreenStyleEvidence({
    reasons: [
      {
        kind: "dependency",
        path: SHARED,
        analysis: fixtureCssAnalysis("unresolved", [":root"]),
      },
    ],
  });

  assert.ok(
    markup.includes(
      evidenceCard(SHARED, {
        open: true,
        count: 1,
        outcomes: [
          [
            "This change can apply anywhere on the screen, so the screen stays in Changes:",
            [":root"],
          ],
        ],
      }),
    ),
  );
});

test("an unresolved outcome without selectors closes with a full stop", () => {
  const markup = renderScreenStyleEvidence({
    reasons: [
      {
        kind: "dependency",
        path: SHARED,
        analysis: fixtureCssAnalysis("unresolved", []),
      },
    ],
  });

  assert.ok(
    markup.includes(
      evidenceCard(SHARED, {
        open: true,
        count: 0,
        outcomes: [
          [
            "This change can apply anywhere on the screen, so the screen stays in Changes.",
            [],
          ],
        ],
      }),
    ),
  );
});

test("excluded stylesheets lead with the outcome and pluralize sensibly", () => {
  const one = renderScreenStyleEvidence({ excluded: [SHARED] });
  assert.ok(
    one.includes(
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this screen.</p>' +
        examinedFiles(SHARED),
    ),
  );

  const many = renderScreenStyleEvidence({ excluded: [SHARED, TOKENS] });
  assert.ok(
    many.includes(
      '<p class="mbk-reset">These stylesheets changed, but none of the changed styles apply to this screen.</p>' +
        examinedFiles(SHARED, TOKENS),
    ),
  );

  const none = renderScreenStyleEvidence({});
  assert.doesNotMatch(
    none,
    /stylesheets? changed|Examined and excluded|mbk-evidence-excluded/,
  );
});
