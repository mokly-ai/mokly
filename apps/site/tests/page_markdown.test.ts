import assert from "node:assert/strict";
import test from "node:test";

import { markdownToMdast, type MdastNode } from "satteri";

import {
  PRICING_GROUPS,
  publishedGroups,
} from "../src/components/pricing/compare-rows.js";
import { PRICING_PLANS } from "../src/components/pricing/page-copy.js";
import { TEAM_SEATS } from "../src/components/pricing/plan-facts.js";
import { PRICING_QUESTIONS } from "../src/components/pricing/questions.js";
import { markdownCopyPath } from "../src/docs/markdown-copy.js";
import {
  HOME_FEATURES,
  HOME_FOUNDATION,
  HOME_HERO,
  HOME_MODULES,
  HOME_STEPS,
} from "../src/home.js";
import { homeMarkdown } from "../src/markdown/home.js";
import { pricingMarkdown } from "../src/markdown/pricing.js";
import { EXTERNAL_LINKS, SITE_PATHS } from "../src/navigation.js";

import { attribute, byClass, byTag, elements } from "./helpers/html.js";
import {
  absoluteUrl,
  markdownLinks,
  markdownNodes,
  markdownPlainText,
} from "./helpers/markdown.js";
import { builtFile, builtPage } from "./helpers/site-output.js";

const ORIGIN = "https://site.example";
const EXTERNAL = new Set<string>(Object.values(EXTERNAL_LINKS));

function headings(tree: MdastNode): string[] {
  return markdownNodes(tree, "heading").map(markdownPlainText);
}

function assertLinksStayOnTheSite(tree: MdastNode): void {
  for (const link of markdownLinks(tree)) {
    if (EXTERNAL.has(link.url)) continue;
    assert.equal(absoluteUrl(link.url).origin, ORIGIN, link.url);
  }
}

test("the home copy gives each home section in page order", () => {
  const tree = markdownToMdast(homeMarkdown(ORIGIN));
  const modules = Object.values(HOME_MODULES);
  assert.deepEqual(headings(tree), [
    "Mokly",
    HOME_HERO.heading,
    `${HOME_FEATURES.heading} ${HOME_FEATURES.headingSecondLine}`,
    ...modules.map((module) => `${module.kicker}: ${module.title}`),
    `${HOME_FOUNDATION.kicker}: ${HOME_FOUNDATION.heading} ${HOME_FOUNDATION.headingSecondLine}`,
  ]);
  const text = markdownPlainText(tree);
  for (const line of [
    HOME_HERO.lead,
    HOME_FEATURES.lead,
    HOME_FOUNDATION.body,
    ...modules.map((module) => module.body),
  ]) {
    assert.ok(text.includes(line), line);
  }
  const lists = markdownNodes(tree, "list");
  assert.deepEqual(
    lists.map((list) => list.children.map(markdownPlainText)),
    [
      [...HOME_FOUNDATION.facts],
      HOME_STEPS.map((step) => `${step.title} ${step.body}`),
    ],
  );
  assertLinksStayOnTheSite(tree);
});

test("the pricing copy keeps each plan's price out of its feature list", () => {
  const tree = markdownToMdast(pricingMarkdown(ORIGIN));
  const plans = Object.values(PRICING_PLANS);
  const lists = markdownNodes(tree, "list");
  assert.deepEqual(
    lists.map((list) => list.children.map(markdownPlainText)),
    plans.map((plan) => [...plan.features]),
  );
  const text = markdownPlainText(tree);
  for (const seat of TEAM_SEATS) {
    assert.ok(
      text.includes(
        `${seat.amount} per ${seat.kind} a month: ${seat.holders}.`,
      ),
      seat.kind,
    );
  }
  assertLinksStayOnTheSite(tree);
});

test("the pricing copy draws each published compare group and every question", () => {
  const tree = markdownToMdast(pricingMarkdown(ORIGIN));
  const groups = publishedGroups(PRICING_GROUPS);
  const tables = markdownNodes(tree, "table");
  assert.equal(tables.length, groups.length);
  for (const [index, group] of groups.entries()) {
    const labels = tables[index]!.children.slice(1).map((row) =>
      markdownPlainText(row.children[0]!),
    );
    assert.deepEqual(
      labels,
      group.rows.map((row) =>
        row.note === undefined ? row.label : `${row.label} (${row.note})`,
      ),
      group.title,
    );
  }
  const titles = headings(tree);
  for (const question of PRICING_QUESTIONS) {
    assert.ok(titles.includes(question.question), question.question);
  }
  for (const group of PRICING_GROUPS.filter(({ ahead }) => ahead)) {
    assert.ok(!titles.includes(group.title), group.title);
  }
});

test("the built home and pricing heads advertise their built Markdown copies", () => {
  const copies = [
    [SITE_PATHS.home, homeMarkdown],
    [SITE_PATHS.pricing, pricingMarkdown],
  ] as const;
  for (const [route, copy] of copies) {
    const links = byTag(builtPage(route), "link");
    const alternates = links
      .filter((link) => attribute(link, "type") === "text/markdown")
      .map((link) => attribute(link, "href"));
    assert.deepEqual(alternates, [markdownCopyPath(route)], route);
    const canonical = links.find(
      (link) => attribute(link, "rel") === "canonical",
    );
    const { origin } = absoluteUrl(attribute(canonical!, "href")!);
    assert.equal(builtFile(markdownCopyPath(route)), copy(origin), route);
  }
});

test("the built docs index links the home and pricing copies", () => {
  const index = markdownToMdast(builtFile("docs", "llms.txt"));
  const paths = markdownLinks(index).map(
    (link) => absoluteUrl(link.url).pathname,
  );
  assert.ok(paths.includes(markdownCopyPath(SITE_PATHS.home)));
  assert.ok(paths.includes(markdownCopyPath(SITE_PATHS.pricing)));
});

test("every built demo drawing, and only a demo drawing, is kept out of snippets", () => {
  const home = builtPage(SITE_PATHS.home);
  const drawings = byClass(home, "site-acme");
  assert.ok(drawings.length > 0, "the home draws the demo app");
  const hidden = elements(
    home,
    (element) => attribute(element, "data-nosnippet") !== undefined,
  );
  assert.deepEqual(hidden, drawings);
});
