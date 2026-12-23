import assert from "node:assert/strict";
import test from "node:test";

import { markdownToMdast } from "satteri";

import { markdownCopyPath } from "../src/docs/markdown-copy.js";
import { DOCS_OVERVIEW, DOCS_PAGES } from "../src/docs/pages.js";

import { firstScreenGuide, guideSample } from "./helpers/docs-sample.js";
import { attribute, byTag } from "./helpers/html.js";
import { absoluteUrl, markdownLinks } from "./helpers/markdown.js";
import { builtFile, builtPage } from "./helpers/site-output.js";

function indexDestinations(index: string): URL[] {
  return markdownLinks(markdownToMdast(index)).map((link) =>
    absoluteUrl(link.url),
  );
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
  const destinations = indexDestinations(index);
  assert.equal(builtFile("docs", "llms.txt"), index);
  assert.deepEqual(
    destinations
      .map((url) => url.pathname)
      .filter((route) => route.startsWith(DOCS_OVERVIEW.route)),
    DOCS_PAGES.map((page) => markdownCopyPath(page.route)),
  );
});

test("the first-screen link in llms.txt leads to a copy with the installed HTML sample", () => {
  const index = builtFile("docs", "llms.txt");
  const guide = firstScreenGuide();
  const path = markdownCopyPath(guide.route);
  const link = indexDestinations(index).find((url) => url.pathname === path);
  assert.ok(link, "llms.txt links the first-screen guide");

  const canonical = byTag(builtPage(guide.route), "link").find(
    (element) => attribute(element, "rel") === "canonical",
  );
  assert.ok(canonical, "the first-screen HTML page advertises a canonical URL");
  const href = attribute(canonical, "href");
  assert.ok(href, "the canonical link has a destination");
  const { origin } = absoluteUrl(href);
  assert.equal(
    link.origin,
    origin,
    "the first-screen index link uses the canonical origin",
  );

  const copy = markdownToMdast(builtFile(link.pathname));
  const screens = markdownLinks(copy).find((node) =>
    node.children.some(
      (child) => child.type === "text" && child.value === "Screens",
    ),
  );
  assert.ok(screens, "the linked copy has a Screens link");
  assert.equal(
    absoluteUrl(screens.url).origin,
    origin,
    "the linked copy's Screens link uses the canonical origin",
  );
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
