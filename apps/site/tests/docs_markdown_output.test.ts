import assert from "node:assert/strict";
import test from "node:test";

import { DOCS_OVERVIEW, DOCS_PAGES } from "../src/docs/pages.js";

import { attribute, byTag } from "./helpers/html.js";
import { builtFile, builtPage } from "./helpers/site-output.js";

test("each built docs head advertises its Markdown copy at the site path", () => {
  for (const page of [DOCS_OVERVIEW, ...DOCS_PAGES]) {
    const [head] = byTag(builtPage(page.route), "head");
    assert.ok(head, page.route);
    const links = byTag(head, "link")
      .filter(
        (link) =>
          attribute(link, "rel") === "alternate" &&
          attribute(link, "type") === "text/markdown",
      )
      .map((link) => attribute(link, "href"));
    assert.deepEqual(links, [page.route + "index.md"], page.route);
  }
});

test("the landing copy and llms.txt publish the same index", () => {
  const index = builtFile("docs", "index.md");
  assert.match(index, /^# Mokly\n/);
  assert.equal(builtFile("docs", "llms.txt"), index);
});

test("llms-full.txt contains each published copy in page order", () => {
  const full = builtFile("docs", "llms-full.txt");
  const copies = DOCS_PAGES.map((page) => builtFile(page.route, "index.md"));
  assert.equal(full, copies.join("\n"));
});
