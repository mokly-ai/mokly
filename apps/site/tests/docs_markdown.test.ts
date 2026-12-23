import assert from "node:assert/strict";
import test from "node:test";

import { markdownCopy, markdownIndex } from "../src/docs/markdown-copy.js";
import type { DocsPage } from "../src/docs/pages.js";
import {
  MOKLY_PACKAGE_VERSION,
  moklyPackagePath,
} from "../src/mokly-package.js";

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
      "- [Pricing](https://docs.example.test/pricing/)",
      "- [Changelog](https://docs.example.test/changelog/)",
      "- [Terms](https://docs.example.test/terms/)",
      "- [Privacy](https://docs.example.test/privacy/)",
      "- [Complaints](https://docs.example.test/complaints/)",
      "- [Security](https://docs.example.test/security/)",
      "",
    ].join("\n"),
  );
});
