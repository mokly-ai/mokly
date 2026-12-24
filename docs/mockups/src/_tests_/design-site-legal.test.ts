import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "parse5";
import { createElement } from "react";

import { TERMS } from "../screens/design/site/parts/legal-documents";
import { SITE_SCREENS } from "../screens/design/site/parts/links";
import { PolicyScreen } from "../screens/design/site/policy_screens";

import {
  attribute,
  byClass,
  elements,
  label,
  siteDocument,
} from "./design-site-test-helpers";
import { wrapperMarkup } from "./wrapper-markup";

/**
 * Each legal document: its screen, title, first section, source file and
 * the effective date of its source, as the machine date and the label.
 */
const policies = [
  [
    "marketing-site/terms",
    "Terms of Service",
    "1. What Mokly does",
    "legal/terms.md",
    "2026-12-24",
    "24 December 2026",
  ],
  [
    "marketing-site/privacy",
    "Privacy Policy",
    "1. Controller and service role",
    "legal/privacy.md",
    "2026-12-24",
    "24 December 2026",
  ],
  [
    "marketing-site/complaints",
    "Complaints",
    "1. How to complain",
    "legal/complaints.md",
    "2026-12-23",
    "23 December 2026",
  ],
  [
    "marketing-site/security",
    "Security",
    "1. Hosting and isolation",
    "legal/security.md",
    "2026-12-24",
    "24 December 2026",
  ],
] as const;

for (const viewport of ["mobile", "desktop"] as const) {
  test(`${viewport}: legal documents show approved copy and navigation`, () => {
    const policyIds = policies.map(([id]) => id);
    for (const [
      id,
      title,
      firstSection,
      ,
      effective,
      effectiveLabel,
    ] of policies) {
      const { document } = siteDocument(id, viewport);
      const body = byClass(document, "site-policy-body")[0];
      assert.ok(body);
      assert.equal(
        label(elements(document, (node) => node.tagName === "h1")[0]!),
        title,
      );
      assert.equal(
        label(elements(body, (node) => node.tagName === "h2")[0]!),
        firstSection,
      );
      const time = elements(document, (node) => node.tagName === "time")[0];
      assert.ok(time);
      assert.equal(attribute(time, "datetime"), effective, id);
      assert.equal(label(time), effectiveLabel, id);
      assert.deepEqual(
        elements(
          byClass(document, "site-policy-links")[0]!,
          (node) => node.tagName === "a",
        )
          .map((node) => attribute(node, "data-mokly-link"))
          .sort(),
        policyIds.filter((policyId) => policyId !== id).sort(),
      );
    }
  });

  test(`${viewport}: a legal document draws its own effective date`, () => {
    const markup = wrapperMarkup(
      createElement(PolicyScreen, {
        active: SITE_SCREENS.terms,
        document: { ...TERMS, effective: "2027-03-09" },
        viewport,
      }),
      { viewport, colorScheme: "light" },
    );
    const time = elements(parse(markup), (node) => node.tagName === "time")[0];
    assert.ok(time);
    assert.equal(attribute(time, "datetime"), "2027-03-09");
    assert.equal(label(time), "9 March 2027");
  });

  test(`${viewport}: each legal document is a page frame labelled with its source file`, () => {
    for (const [id, , , file] of policies) {
      const { document } = siteDocument(id, viewport);
      const main = elements(document, (node) => node.tagName === "main")[0];
      assert.ok(main, id);
      const frames = byClass(main, "site-page-frame");
      assert.equal(frames.length, 1, id);
      const frame = frames[0]!;
      const name = byClass(frame, "site-frame-name")[0];
      assert.ok(name, id);
      assert.equal(label(name), file);
      assert.equal(attribute(name, "aria-hidden"), "true", id);
      const selection = byClass(frame, "site-sel")[0];
      assert.ok(selection, id);
      assert.equal(attribute(selection, "aria-hidden"), "true", id);
      assert.deepEqual(
        byClass(selection, "site-sel-handle").map((node) =>
          attribute(node, "class"),
        ),
        [
          "site-sel-handle site-sel-handle--nw",
          "site-sel-handle site-sel-handle--ne",
          "site-sel-handle site-sel-handle--se",
          "site-sel-handle site-sel-handle--sw",
        ],
        id,
      );
      const sheet = byClass(frame, "site-page-sheet")[0];
      assert.ok(sheet, id);
      for (const part of [
        "site-document-intro",
        "site-policy-body",
        "site-policy-links",
      ])
        assert.equal(byClass(sheet, part).length, 1, `${id}: ${part}`);
    }
  });
}
