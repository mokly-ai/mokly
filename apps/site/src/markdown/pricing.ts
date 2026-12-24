/**
 * The pricing page's Markdown copy at `/pricing/index.md`: the hero, the
 * plans, the published compare groups and the questions, from the modules
 * that the page renders, in the order the page shows them. The copy leaves
 * out the depicted canvas: the frame labels, the selection and the people.
 */

import type {
  PricingGroup,
  PricingValue,
} from "../components/pricing/compare-rows.js";
import {
  PRICING_COLUMNS,
  PRICING_GROUPS,
  publishedGroups,
} from "../components/pricing/compare-rows.js";
import { PRICING_HERO } from "../components/pricing/hero-copy.js";
import {
  PRICING_BOXES,
  PRICING_PLANS,
  PRICING_SECTIONS,
  type PricingPlanCopy,
} from "../components/pricing/page-copy.js";
import { TEAM_SEATS } from "../components/pricing/plan-facts.js";
import { PRICING_QUESTIONS } from "../components/pricing/questions.js";

import { markdownDocument, markdownLink, markdownText } from "./text.js";

/** One compare value as table cell text, in the words a screen reader hears. */
function cell(value: PricingValue): string {
  if (value === true) return "Included";
  if (value === false) return "Not included";
  if (typeof value === "string") return markdownText(value);
  if ("token" in value) return "`" + value.token + "`";
  return markdownText(`${value.lines.join(", ")} ${value.note}`);
}

function compareTable(group: PricingGroup): string {
  const head = PRICING_COLUMNS.map(
    (column) => `${column.plan} (${column.line})`,
  );
  const rows = group.rows.map((row) => {
    const label =
      row.note === undefined ? row.label : `${row.label} (${row.note})`;
    const values = PRICING_COLUMNS.map((column) =>
      cell(row.values[column.key]),
    );
    return `| ${[markdownText(label), ...values].join(" | ")} |`;
  });
  return [
    `| Property | ${head.map((text) => markdownText(text)).join(" | ")} |`,
    `| --- |${" --- |".repeat(head.length)}`,
    ...rows,
  ].join("\n");
}

function planBlocks(plan: PricingPlanCopy, origin: string): string[] {
  const price =
    plan.price === undefined
      ? TEAM_SEATS.map(
          (seat) => `${seat.amount} per ${seat.kind} a month: ${seat.holders}.`,
        ).join(" ")
      : `${plan.price.amount}. ${plan.price.note}`;
  const action = markdownLink(plan.action.label, plan.action.href, origin);
  return [
    "#### " + markdownText(plan.name, "heading"),
    markdownText(plan.summary, "paragraph"),
    markdownText(price, "paragraph"),
    plan.features.map((feature) => "- " + markdownText(feature)).join("\n"),
    plan.fine === undefined ? action : `${action}. ${markdownText(plan.fine)}`,
  ];
}

/** A section box as a heading and its label, such as `@mokly/mokly`. */
function boxBlocks(box: { readonly meta: string; readonly tag: string }) {
  return [
    "### " + markdownText(box.tag, "heading"),
    markdownText(box.meta, "paragraph"),
  ];
}

/** The pricing page's Markdown copy, with every link absolute on `origin`. */
export function pricingMarkdown(origin: string): string {
  const { cli, cloud } = PRICING_BOXES;
  const { questionsAction } = PRICING_SECTIONS;
  return markdownDocument([
    "# " + markdownText(PRICING_HERO.kicker, "heading"),
    "## " +
      markdownText(
        `${PRICING_HERO.heading} ${PRICING_HERO.headingSecondLine}`,
        "heading",
      ),
    markdownText(PRICING_HERO.lead, "paragraph"),
    "## " + markdownText(PRICING_SECTIONS.plans, "heading"),
    ...boxBlocks(cli),
    ...planBlocks(PRICING_PLANS.openSource, origin),
    ...boxBlocks(cloud),
    ...planBlocks(PRICING_PLANS.free, origin),
    ...planBlocks(PRICING_PLANS.team, origin),
    "## " + markdownText(PRICING_SECTIONS.compare, "heading"),
    ...publishedGroups(PRICING_GROUPS).flatMap((group) => [
      "### " + markdownText(group.title, "heading"),
      compareTable(group),
    ]),
    "## " +
      markdownText(
        `${PRICING_SECTIONS.questions} ${PRICING_SECTIONS.questionsSecondLine}`,
        "heading",
      ),
    ...PRICING_QUESTIONS.flatMap((question) => [
      "### " + markdownText(question.question, "heading"),
      markdownText(question.answer, "paragraph"),
    ]),
    markdownLink(questionsAction.label, questionsAction.href, origin),
  ]);
}
