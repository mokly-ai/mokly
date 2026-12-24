import assert from "node:assert/strict";
import test from "node:test";

import { markdownToMdast, type MdastNode } from "satteri";

import { markdownCopy, markdownIndex } from "../src/docs/markdown-copy.js";
import type { DocsPage } from "../src/docs/pages.js";
import {
  MOKLY_PACKAGE_VERSION,
  moklyPackagePath,
} from "../src/mokly-package.js";

import { absoluteUrl, markdownLinks } from "./helpers/markdown.js";

const ORIGIN = "https://docs.example.test";
const INSTALL: DocsPage = {
  id: "start/install",
  kind: "guide",
  order: 1,
  section: "start",
  source: "install.md",
  route: "/docs/start/install/",
  title: "Install",
  description: "Install the CLI.",
};

test("the copy rewrites destinations and strips metadata while preserving sample code", () => {
  const source = [
    "---",
    "title: Install",
    "---",
    "",
    "<!-- x-release-please-start-version -->",
    "",
    '✨ [Pricing](</pricing/?plan=team#trial> "Plans")<!-- citation --> and ![brand][mark].',
    "",
    "[mark]: /brand/mark.svg",
    "",
    '![`Example ](/brand/mark.svg "inside code")`](/brand/mark.svg "Keep ](/brand/mark.svg tail")',
    "",
    "[Literal query](/pricing/?value=&amp;amp;).",
    "",
    '<div><img src="/brand/icon.png"><!-- citation --></div>',
    "",
    "> ~~~~html sample=specs/welcome.screen.html",
    '> <a href="/pricing/">[Pricing](/pricing/)</a>',
    "> <!-- part of the HTML example -->",
    "> ~~~",
    "> ~~~~",
    "",
    "Use `[Pricing](/pricing/)<!-- literal -->`.",
    "",
  ].join("\n");

  assert.equal(
    markdownCopy(INSTALL, source, ORIGIN),
    [
      "# Install",
      "",
      "Install the CLI.",
      "",
      '✨ [Pricing](<https://docs.example.test/pricing/?plan=team#trial> "Plans") and ![brand][mark].',
      "",
      "[mark]: https://docs.example.test/brand/mark.svg",
      "",
      '![`Example ](/brand/mark.svg "inside code")`](https://docs.example.test/brand/mark.svg "Keep ](/brand/mark.svg tail")',
      "",
      "[Literal query](https://docs.example.test/pricing/?value=&amp;amp;).",
      "",
      '<div><img src="https://docs.example.test/brand/icon.png"></div>',
      "",
      "> ~~~~html",
      '> <a href="/pricing/">[Pricing](/pricing/)</a>',
      "> <!-- part of the HTML example -->",
      "> ~~~",
      "> ~~~~",
      "",
      "Use `[Pricing](/pricing/)<!-- literal -->`.",
      "",
    ].join("\n"),
  );
});

test("a Reference copy uses the published routes and tag and keeps unmapped links", () => {
  const reference = {
    ...INSTALL,
    kind: "reference" as const,
    source: moklyPackagePath("docs", "protocol", "mokly-upload.md"),
    title: "Catalogue upload",
    description: "Publish a catalogue.",
  };
  const source = [
    "# Original title",
    "",
    "[Delivery](./mokly-export-delivery.md#hosting-contract)",
    "[Readme](../../README.md) [Outside](../../../outside.md)",
    "[Local](#local) [CDN](//cdn.example.test/doc.txt)",
    "",
    "# Later heading",
    "",
  ].join("\n");

  assert.equal(
    markdownCopy(reference, source, ORIGIN),
    [
      "# Catalogue upload",
      "",
      "Publish a catalogue.",
      "",
      "[Delivery](https://docs.example.test/docs/reference/export-delivery/#hosting-contract)",
      `[Readme](https://github.com/mokly-ai/mokly/blob/v${MOKLY_PACKAGE_VERSION}/README.md) [Outside](../../../outside.md)`,
      "[Local](#local) [CDN](//cdn.example.test/doc.txt)",
      "",
      "# Later heading",
      "",
    ].join("\n"),
  );
});

test("the index lists the pages in section order and links the other site pages", () => {
  const quickStart: DocsPage = {
    ...INSTALL,
    id: "start/quick-start",
    order: 2,
    route: "/docs/start/quick-start/",
    title: "Quick start",
    description: "Build a catalogue.",
  };
  const cloud: DocsPage = {
    ...INSTALL,
    id: "cloud/overview",
    kind: "page",
    section: "cloud",
    route: "/docs/cloud/overview/",
    title: "Overview",
    description: "Publish a branch.",
    status: "ahead",
  };

  assert.equal(
    markdownIndex(
      [
        { id: "start", title: "Getting started", pages: [INSTALL, quickStart] },
        { id: "cloud", title: "Mokly Cloud", pages: [cloud] },
      ],
      "Build mockup catalogues.",
      ORIGIN,
    ),
    [
      "# Mokly",
      "",
      "> Build mockup catalogues.",
      "",
      "Run `npx mokly skills install` to add Mokly skills to your coding agent.",
      "",
      "## Getting started",
      "",
      "- [Install](https://docs.example.test/docs/start/install/index.md): Install the CLI.",
      "- [Quick start](https://docs.example.test/docs/start/quick-start/index.md): Build a catalogue.",
      "",
      "## Mokly Cloud",
      "",
      "- [Overview](https://docs.example.test/docs/cloud/overview/index.md): Publish a branch.",
      "",
      "## More",
      "",
      "- [Home](https://docs.example.test/index.md)",
      "- [Pricing](https://docs.example.test/pricing/index.md)",
      "- [Changelog](https://docs.example.test/changelog/)",
      "- [Terms](https://docs.example.test/terms/)",
      "- [Privacy](https://docs.example.test/privacy/)",
      "- [Complaints](https://docs.example.test/complaints/)",
      "- [Security](https://docs.example.test/security/)",
      "",
    ].join("\n"),
  );
});

function literalText(children: readonly MdastNode[]): string {
  return children
    .map((child) => {
      assert.ok(
        child.type === "text",
        `Expected plain text, got ${child.type}`,
      );
      return child.value;
    })
    .join("");
}

test("index labels and descriptions render as plain text with the exact copy URLs", () => {
  const titles = [
    "Write [Install](/docs/start/install/) in Markdown",
    "a] b",
    "A trailing backslash \\",
    "*test*",
    "`test`",
    "<b>",
  ];
  const description = "Use ~one~, _two_, and &copy;.";
  const pages = titles.map((title, i) => ({
    ...INSTALL,
    title,
    description,
    route: `/docs/start/example-${i}/`,
  }));
  const index = markdownIndex(
    [{ id: "start", title: "Getting started #", pages }],
    "> Build *mockups*.",
    ORIGIN,
  );
  const tree = markdownToMdast(index, { features: { gfm: true } });
  const list = tree.children.find((node) => node.type === "list");
  assert.ok(list);
  assert.deepEqual(
    markdownLinks(list).map((link) => [
      literalText(link.children),
      absoluteUrl(link.url).href,
    ]),
    titles.map((title, i) => [
      title,
      `https://docs.example.test/docs/start/example-${i}/index.md`,
    ]),
  );
  for (const item of list.children) {
    const paragraph = item.children[0];
    assert.ok(paragraph?.type === "paragraph");
    assert.equal(literalText(paragraph.children.slice(1)), ": " + description);
  }

  const quote = tree.children.find((node) => node.type === "blockquote");
  const overview = quote?.children[0];
  assert.ok(overview?.type === "paragraph");
  assert.equal(literalText(overview.children), "> Build *mockups*.");
  const heading = tree.children.find(
    (node) => node.type === "heading" && node.depth === 2,
  );
  assert.ok(heading?.type === "heading");
  assert.equal(literalText(heading.children), "Getting started #");
});

test("copy headings keep closing hashes and descriptions stay plain paragraphs", () => {
  const title = "Read [this] and `that` #";
  const descriptions = [
    "> Quote",
    "1. Numbered item",
    "2) Numbered item",
    "+ List item",
    "# Heading",
    "---",
    "    Indented text",
    "Use ~one~, &copy;, <b>, \\, [brackets], *stars*, _words_, `code`, and |.",
  ];
  for (const description of descriptions) {
    const copy = markdownCopy(
      { ...INSTALL, title, description },
      "Body.\n",
      ORIGIN,
    );
    const [heading, paragraph] = markdownToMdast(copy, {
      features: { gfm: true },
    }).children;
    assert.ok(heading?.type === "heading");
    assert.equal(literalText(heading.children), title);
    assert.ok(paragraph?.type === "paragraph", description);
    assert.equal(literalText(paragraph.children), description);
  }
});
