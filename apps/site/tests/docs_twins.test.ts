import assert from "node:assert/strict";
import test from "node:test";

import { llmsDocument } from "../src/docs/llms.js";
import type { DocsPage } from "../src/docs/pages.js";
import { GITHUB_BLOB } from "../src/docs/reference.js";
import { markdownTwin } from "../src/docs/twins.js";
import { moklyPackagePath } from "../src/mokly-package.js";

const origin = "https://mokly.example";

test("a guide twin holds the title, the lead and the authored body without frontmatter", () => {
  const guide: DocsPage = {
    description: "Add Mokly.",
    id: "start/install",
    kind: "guide",
    order: 2,
    route: "/docs/start/install/",
    section: "start",
    source: "/guides/start/install.md",
    title: "Install",
  };
  const source = [
    "---",
    'title: "Install"',
    'description: "Add Mokly."',
    'section: "start"',
    "order: 2",
    "---",
    "",
    "## Requirements",
    "",
    "Read [upload](/docs/reference/upload/) and [config](../authoring/config.md).",
    "",
  ].join("\n");
  assert.equal(
    markdownTwin(guide, source),
    [
      "# Install",
      "",
      "Add Mokly.",
      "",
      "## Requirements",
      "",
      "Read [upload](/docs/reference/upload/) and [config](../authoring/config.md).",
      "",
    ].join("\n"),
  );
});

test("a published document twin drops its own title and sends its links where its page does", () => {
  const reference: DocsPage = {
    description: "The upload.",
    id: "reference/upload",
    kind: "reference",
    order: 3,
    route: "/docs/reference/upload/",
    section: "reference",
    source: moklyPackagePath("docs", "protocol", "mokly-upload.md"),
    title: "Catalogue upload",
  };
  const source = [
    "# Catalogue Upload v3",
    "",
    "## Boundary",
    "",
    'See the [exchange](./mokly-upload-exchange.md#upload-exchange "Exchange"),',
    "the [plan](../../plans/x.md), [limits](#limits) and [npm](https://www.npmjs.com/).",
    "",
  ].join("\n");
  assert.equal(
    markdownTwin(reference, source),
    [
      "# Catalogue upload",
      "",
      "The upload.",
      "",
      "## Boundary",
      "",
      'See the [exchange](/docs/reference/upload-exchange/#upload-exchange "Exchange"),',
      `the [plan](${GITHUB_BLOB}plans/x.md), [limits](#limits) and [npm](https://www.npmjs.com/).`,
      "",
    ].join("\n"),
  );
});

test("llms.txt lists the landing first, then each section and its pages in order", () => {
  const landing = {
    description: "Start here.",
    route: "/docs/",
    title: "Getting started",
  };
  const sections = [
    {
      pages: [
        {
          description: "Add Mokly.",
          route: "/docs/start/install/",
          title: "Install",
        },
      ],
      title: "Getting started",
    },
    {
      pages: [
        {
          description: "The upload.",
          route: "/docs/reference/upload/",
          title: "Catalogue upload",
        },
        {
          description: "The exchange.",
          route: "/docs/reference/upload-exchange/",
          title: "Catalogue upload exchange",
        },
      ],
      title: "Reference",
    },
  ];
  assert.equal(
    llmsDocument(origin, landing, sections),
    [
      "# Mokly",
      "",
      "> Start here.",
      "",
      "## Getting started",
      "",
      "- [Getting started](https://mokly.example/docs.md): Start here.",
      "- [Install](https://mokly.example/docs/start/install.md): Add Mokly.",
      "",
      "## Reference",
      "",
      "- [Catalogue upload](https://mokly.example/docs/reference/upload.md): The upload.",
      "- [Catalogue upload exchange](https://mokly.example/docs/reference/upload-exchange.md): The exchange.",
      "",
    ].join("\n"),
  );
});
