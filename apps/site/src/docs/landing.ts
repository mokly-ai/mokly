/**
 * The text of the documentation landing, the Getting started overview: the
 * install command and the shape of the rest of the documentation. The landing
 * page renders this text, and its Markdown twin writes the same text, so the
 * page and the twin cannot say different things.
 */

import type { DocsHeading } from "./headings.js";
import { DOCS_OVERVIEW, DOCS_SECTIONS } from "./pages.js";
import { SECTION_SUMMARIES } from "./sections.js";
import { twinDocument } from "./twins.js";
import { INSTALL_COMMAND } from "./version.js";

/** The first part: the heading, the text, the install command and the text after it. */
export const LANDING_INSTALL = Object.freeze({
  heading: { depth: 2, slug: "install-mokly", text: "Install Mokly" },
  lead: "Mokly runs from the repository that holds your components, as a development dependency. Screens written in React also need React and React DOM.",
  next: "Next, describe where your screens live, author one screen and open the catalogue in your browser. The seven pages under Getting started take you through it in order.",
});

/** One line of What is here: a section, its first page and what it covers. */
export interface LandingSection {
  readonly route: string;
  readonly summary: string;
  readonly title: string;
}

/** The second part: the heading and one line for each section. */
export const LANDING_CONTENTS = Object.freeze({
  heading: { depth: 2, slug: "what-is-here", text: "What is here" },
  sections: DOCS_SECTIONS.flatMap((section): LandingSection[] => {
    const first = section.pages[0];
    return first
      ? [
          {
            route: first.route,
            summary: SECTION_SUMMARIES[section.id],
            title: section.title,
          },
        ]
      : [];
  }),
});

/** The headings that On this page lists. */
export const LANDING_HEADINGS: readonly DocsHeading[] = [
  LANDING_INSTALL.heading,
  LANDING_CONTENTS.heading,
];

/** The body of the landing in Markdown. Its links keep the page routes. */
export function landingMarkdown(): string {
  return [
    `## ${LANDING_INSTALL.heading.text}`,
    LANDING_INSTALL.lead,
    `\`\`\`shell\n${INSTALL_COMMAND}\n\`\`\``,
    LANDING_INSTALL.next,
    `## ${LANDING_CONTENTS.heading.text}`,
    LANDING_CONTENTS.sections
      .map(
        (section) =>
          `- [${section.title}](${section.route}) — ${section.summary}`,
      )
      .join("\n"),
  ].join("\n\n");
}

/** The twin of the landing, served at `/docs.md`. */
export function landingTwin(): string {
  return twinDocument(
    DOCS_OVERVIEW.title,
    DOCS_OVERVIEW.description,
    landingMarkdown(),
  );
}
