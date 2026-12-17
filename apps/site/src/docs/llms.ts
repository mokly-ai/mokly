/**
 * `/llms.txt`, the index of the agent-readable documentation in the llms.txt
 * format: the name, the description of the landing as a quote, and then one
 * heading for each section with the twin of each of its pages, the landing
 * first. Every link is absolute on the site origin, as in the sitemap.
 */

import { canonicalUrl } from "../metadata.js";

import { twinRoute } from "./twins.js";

/** One page that the index lists. */
export interface ListedPage {
  readonly description: string;
  readonly route: string;
  readonly title: string;
}

/** One section of the index, with its pages in order. */
export interface ListedSection {
  readonly pages: readonly ListedPage[];
  readonly title: string;
}

function item(page: ListedPage, origin: string): string {
  const twin = canonicalUrl(twinRoute(page.route), origin);
  return `- [${page.title}](${twin}): ${page.description}`;
}

/** The `/llms.txt` document of the landing and the sections on an origin. */
export function llmsDocument(
  origin: string,
  landing: ListedPage,
  sections: readonly ListedSection[],
): string {
  const blocks = ["# Mokly", `> ${landing.description}`];
  sections.forEach((section, index) => {
    const pages = index === 0 ? [landing, ...section.pages] : section.pages;
    blocks.push(
      `## ${section.title}`,
      pages.map((page) => item(page, origin)).join("\n"),
    );
  });
  return `${blocks.join("\n\n")}\n`;
}
