import assert from "node:assert/strict";
import test from "node:test";

import type { RenderSession } from "../packages/mokly/src/authoring/runtime.js";
import { HtmlInput } from "../packages/mokly/src/sidecar/html_input.js";
import { finishMarkup } from "../packages/mokly/src/sidecar/markup.js";
import { splice } from "../packages/mokly/src/sidecar/splice.js";
import type { Replacement } from "../packages/mokly/src/sidecar/splice.js";

/** The splice of `main`: each replacement into the whole string, from the last start. */
function sequentialSplice(
  html: string,
  replacements: readonly Replacement[],
): string {
  for (const replacement of [...replacements].sort((a, b) => b.start - a.start))
    html =
      html.slice(0, replacement.start) +
      replacement.text +
      html.slice(replacement.end);
  return html;
}

const cases: {
  name: string;
  html: string;
  replacements: Replacement[];
  expected: string;
}[] = [
  {
    name: "disjoint ranges in any order",
    html: "0123456789",
    replacements: [
      { start: 6, end: 8, text: "X" },
      { start: 1, end: 3, text: "YY" },
    ],
    expected: "0YY345X89",
  },
  {
    name: "adjacent ranges",
    html: "0123456789",
    replacements: [
      { start: 2, end: 4, text: "a" },
      { start: 4, end: 6, text: "b" },
    ],
    expected: "01ab6789",
  },
  {
    name: "a range at the start and a range at the end",
    html: "<x>middle</x>",
    replacements: [
      { start: 9, end: 13, text: "]" },
      { start: 0, end: 3, text: "[" },
    ],
    expected: "[middle]",
  },
  {
    name: "an empty replacement text",
    html: "a<style>s</style>b",
    replacements: [{ start: 1, end: 17, text: "" }],
    expected: "ab",
  },
  {
    name: "an empty range",
    html: "ab",
    replacements: [{ start: 1, end: 1, text: "X" }],
    expected: "aXb",
  },
  {
    name: "no replacements",
    html: "abc",
    replacements: [],
    expected: "abc",
  },
  {
    name: "a range inside another range",
    html: '<style href="t">a</style>!',
    replacements: [
      { start: 7, end: 15, text: 'href="longer"' },
      { start: 0, end: 25, text: "" },
    ],
    expected: "tyle>!",
  },
  {
    name: "two ranges with one start",
    html: "0123456789",
    replacements: [
      { start: 2, end: 2, text: "I" },
      { start: 2, end: 4, text: "R" },
    ],
    expected: "01R3456789",
  },
];

test("splice gives the bytes of the sequential splice for each case", () => {
  for (const { name, html, replacements, expected } of cases) {
    assert.equal(sequentialSplice(html, replacements), expected, name);
    assert.equal(splice(html, replacements), expected, name);
  }
});

/** A render session whose only behaviour is the given logical link mapping. */
function linkSession(logicalLink: (value: string) => string): RenderSession {
  return {
    context: { viewport: "desktop", colorScheme: "light" },
    sourceRoot: "/",
    dependencyRoots: [],
    sourcePaths: new Map(),
    location: "test",
    inputIds: new Map(),
    nestedOwner: { kind: "entry", seen: new Set() },
    displaced: new Map(),
    instances: [],
    regions: 0,
    slots: [],
    registrations: {
      get: () => undefined,
      split: () => "",
    },
    markers: new Map(),
    placeholders: new Set(),
    boundaries: () => [null, null],
    nextRegion: () => "r-1",
    link: () => "",
    logicalLink,
  };
}

test("finishMarkup keeps the bytes of main for a deferred link on an extracted style element", () => {
  const result = finishMarkup(
    new HtmlInput(
      '<div><style href="mock:mokly-reference-x">a{color:red}</style><p>after</p></div>',
    ),
    linkSession((value) =>
      value === "mock:mokly-reference-x"
        ? "mock:screens/a-much-longer-target-path"
        : value,
    ),
  );
  assert.equal(result.html, "<div>lor:red}</style><p>after</p></div>");
  assert.deepEqual(
    result.styles.map((style) => style.css),
    ["a{color:red}"],
  );
});
