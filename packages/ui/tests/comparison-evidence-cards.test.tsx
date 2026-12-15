import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import {
  ComparisonEvidence,
  type EvidenceStylesheet,
} from "../src/comparison-evidence/comparison-evidence.js";

const MATCHED = "Changed styles that apply to this screen:";
const OUTSIDE =
  "These changed styles also apply outside the changed components on this screen:";
const ANYWHERE =
  "This change can apply anywhere on the screen, so the screen stays in Changes:";
const UNNAMED =
  "This change can apply anywhere on the screen, so the screen stays in Changes.";

/** A stylesheet with one outcome and one selector. */
const CHANGED: EvidenceStylesheet = {
  path: "static/mokly-generated/styles/changed.css",
  outcomes: [{ lead: ANYWHERE, selectors: [":root"] }],
};

/** A second stylesheet with outcomes. */
const THEME: EvidenceStylesheet = {
  path: "styles/theme.css",
  outcomes: [{ lead: OUTSIDE, selectors: [".accent"] }],
};

/** A changed file without outcomes, such as a font. */
const FONT: EvidenceStylesheet = { path: "fonts/inter.woff2", outcomes: [] };

/** The evidence of a screen whose changed files are `stylesheets`. */
function Evidence({
  stylesheets,
}: {
  stylesheets: readonly EvidenceStylesheet[];
}) {
  return (
    <ComparisonEvidence
      base=""
      files={{
        lead: "Changes to these files may affect this screen:",
        stylesheets,
      }}
      mark="data-workspace-evidence"
    />
  );
}

/** Whether each card that opens is open, in order. */
function openCards(container: HTMLElement): boolean[] {
  return [...container.querySelectorAll("details")].map((card) => card.open);
}

/**
 * The name that a header's content gives it, as a browser computes it for
 * text: the text without each part hidden from assistive technology, with
 * each run of whitespace read as one space. The role queries of Testing
 * Library give a `summary` no role, so they cannot find a header by name.
 */
function contentName(element: Element): string {
  const text = (node: Node): string =>
    node instanceof Element
      ? node.getAttribute("aria-hidden") === "true"
        ? ""
        : [...node.childNodes].map(text).join("")
      : node.nodeType === Node.TEXT_NODE
        ? (node.textContent ?? "")
        : "";
  return text(element).replace(/\s+/gu, " ").trim();
}

/** Each child node of an element, as its node name and its text. */
function nodes(element: Element): [string, string | null][] {
  return [...element.childNodes].map((node) => [
    node.nodeName,
    node.textContent,
  ]);
}

test("a lone stylesheet with outcomes starts open, also beside a file without outcomes, and several start closed", () => {
  for (const [name, stylesheets, open] of [
    ["one stylesheet", [CHANGED], [true]],
    ["one stylesheet and a font", [FONT, CHANGED], [true]],
    ["two stylesheets", [CHANGED, THEME], [false, false]],
  ] as const) {
    const { container, unmount } = render(
      <Evidence stylesheets={stylesheets} />,
    );
    assert.deepEqual(openCards(container), open, name);
    unmount();
  }
});

test("a file without outcomes and an examined and excluded file are static cards without a toggle", () => {
  const { container } = render(
    <ComparisonEvidence
      base=""
      excluded={{
        paths: ["styles/print.css"],
        sentence:
          "This stylesheet changed, but none of the changed styles apply to this screen.",
      }}
      files={{
        lead: "Changes to these files may affect this screen:",
        stylesheets: [FONT],
      }}
      mark="data-workspace-evidence"
    />,
  );
  assert.equal(container.querySelectorAll("details, summary").length, 0);
  assert.deepEqual(
    [...container.querySelectorAll(".mbk-evidence-file")].map((card) => [
      card.tagName,
      card.textContent,
    ]),
    [
      ["DIV", " inter.woff2 fonts/"],
      ["DIV", " print.css styles/"],
    ],
  );
});

test("a reader's toggle holds while one stylesheet stays listed, and the open rule applies again when several are", () => {
  const { container, rerender } = render(<Evidence stylesheets={[CHANGED]} />);
  const card = container.querySelector("details")!;
  card.open = false;
  rerender(<Evidence stylesheets={[{ ...CHANGED }]} />);
  assert.deepEqual(openCards(container), [false]);
  card.open = true;
  rerender(<Evidence stylesheets={[CHANGED, THEME]} />);
  assert.deepEqual(openCards(container), [false, false]);
});

test("a card's header names the file, its folder, and the number of its changed styles in words, with a selector of two outcomes counted once", () => {
  const { container } = render(
    <Evidence
      stylesheets={[
        CHANGED,
        {
          path: "styles/theme.css",
          outcomes: [
            { lead: MATCHED, selectors: [".accent", ".badge"] },
            { lead: OUTSIDE, selectors: [".card"] },
          ],
        },
        {
          path: "styles/motion.css",
          outcomes: [{ lead: UNNAMED, selectors: [] }],
        },
        // `.heading` matches on one view and is unresolved on another, so
        // both outcomes list it.
        {
          path: "styles/heading.css",
          outcomes: [
            { lead: MATCHED, selectors: [".action", ".heading"] },
            { lead: ANYWHERE, selectors: [".heading"] },
          ],
        },
      ]}
    />,
  );
  const headers = [...container.querySelectorAll("summary")];
  assert.deepEqual(headers.map(contentName), [
    "changed.css static/mokly-generated/styles/ 1 changed style",
    "theme.css styles/ 3 changed styles",
    "motion.css styles/",
    "heading.css styles/ 2 changed styles",
  ]);
  assert.deepEqual(
    headers.map(
      (header) =>
        header.querySelector('.mbk-evidence-count > [aria-hidden="true"]')
          ?.textContent,
    ),
    ["1", "3", undefined, "2"],
  );
});

test("a folder splits into its parts after each slash, and a selector at its break points, with its text unchanged", () => {
  const selectors = [
    ".fo-package-slot-center:not(.fo-package-slot-compact)",
    "main a",
    '[data-state="a.b"]',
    ".md\\:flex",
    "a::before",
    "ul>li~li+li",
  ];
  const { container } = render(
    <Evidence
      stylesheets={[
        { path: CHANGED.path, outcomes: [{ lead: MATCHED, selectors }] },
      ]}
    />,
  );
  assert.deepEqual(
    nodes(container.querySelector(".mbk-evidence-file-folder")!),
    [
      ["SPAN", "static/"],
      ["SPAN", "mokly-generated/"],
      ["SPAN", "styles/"],
    ],
  );
  const codes = [...container.querySelectorAll("code")];
  assert.deepEqual(
    codes.map((code) => code.textContent),
    selectors,
  );
  assert.deepEqual(codes.map(nodes), [
    [
      ["SPAN", ".fo-package-slot-center"],
      ["SPAN", ":not("],
      ["SPAN", ".fo-package-slot-compact)"],
    ],
    [
      ["SPAN", "main"],
      ["#text", " "],
      ["SPAN", "a"],
    ],
    [["SPAN", '[data-state="a.b"]']],
    [["SPAN", ".md\\:flex"]],
    [
      ["SPAN", "a"],
      ["SPAN", "::before"],
    ],
    [
      ["SPAN", "ul"],
      ["SPAN", ">li"],
      ["SPAN", "~li"],
      ["SPAN", "+li"],
    ],
  ]);
});
