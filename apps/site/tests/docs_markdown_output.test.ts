import assert from "node:assert/strict";
import test from "node:test";

import { markdownToMdast, type MdastNode } from "satteri";

import { markdownCopyPath } from "../src/docs/markdown-copy.js";
import { DOCS_OVERVIEW, DOCS_PAGES } from "../src/docs/pages.js";

import { firstScreenGuide, guideSample } from "./helpers/docs-sample.js";
import { attribute, byTag } from "./helpers/html.js";
import { builtFile, builtPage } from "./helpers/site-output.js";

function indexDestinations(node: MdastNode): URL[] {
  if (node.type === "link") return [new URL(node.url)];
  return "children" in node ? node.children.flatMap(indexDestinations) : [];
}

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
  assert.deepEqual(
    indexDestinations(markdownToMdast(index))
      .map((url) => url.pathname)
      .filter((route) => route.startsWith(DOCS_OVERVIEW.route)),
    DOCS_PAGES.map((page) => markdownCopyPath(page.route)),
  );
});

test("the first-screen link in llms.txt leads to a copy with the installed HTML sample", () => {
  const index = markdownToMdast(builtFile("docs", "llms.txt"));
  const path = markdownCopyPath(firstScreenGuide().route);
  const link = indexDestinations(index).find((url) => url.pathname === path);
  assert.ok(link, "llms.txt links the first-screen guide");
  const copy = markdownToMdast(builtFile(link.pathname));
  const samples = copy.children
    .filter((node) => node.type === "code")
    .filter((code) => code.lang === "html" && code.meta === null)
    .map((code) => code.value);
  assert.ok(
    samples.includes(guideSample()),
    "the linked copy has the installed sample in a plain HTML fence",
  );
});

test("llms-full.txt contains each published copy in page order", () => {
  const full = builtFile("docs", "llms-full.txt");
  const copies = DOCS_PAGES.map((page) => builtFile(page.route, "index.md"));
  assert.equal(full, copies.join("\n"));
});
