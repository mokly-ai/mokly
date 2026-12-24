/**
 * The home page's Markdown copy at `/index.md`: the home copy of
 * `src/home.ts` and the targets of its actions, in the order the page shows
 * them. The copy leaves out the depicted demo app and the canvas around it,
 * because they are drawings and not facts about Mokly.
 */

import {
  HOME_FEATURES,
  HOME_FOUNDATION,
  HOME_HERO,
  HOME_MODULES,
  HOME_STEPS,
  type HomeModuleCopy,
} from "../home.js";
import { EXTERNAL_LINKS, GET_STARTED_PATH, SITE_PATHS } from "../navigation.js";

import { markdownDocument, markdownLink, markdownText } from "./text.js";

/** A two-line section heading as one heading line. */
function sectionHeading(first: string, second: string): string {
  return "## " + markdownText(`${first} ${second}`, "heading");
}

/** The home's Markdown copy, with every link absolute on `origin`. */
export function homeMarkdown(origin: string): string {
  const modules = Object.values(HOME_MODULES).flatMap(
    (module: HomeModuleCopy) => [
      "### " + markdownText(`${module.kicker}: ${module.title}`, "heading"),
      markdownText(module.body, "paragraph"),
      ...(module.action === undefined
        ? []
        : [markdownLink(module.action.label, module.action.href, origin)]),
    ],
  );
  return markdownDocument([
    "# Mokly",
    "## " + markdownText(HOME_HERO.heading, "heading"),
    markdownText(HOME_HERO.lead, "paragraph"),
    [
      markdownLink("Get started", GET_STARTED_PATH, origin),
      markdownLink("Download for Mac", EXTERNAL_LINKS.desktopReleases, origin),
    ].join(" · "),
    sectionHeading(HOME_FEATURES.heading, HOME_FEATURES.headingSecondLine),
    markdownText(HOME_FEATURES.lead, "paragraph"),
    ...modules,
    sectionHeading(
      `${HOME_FOUNDATION.kicker}: ${HOME_FOUNDATION.heading}`,
      HOME_FOUNDATION.headingSecondLine,
    ),
    markdownText(HOME_FOUNDATION.body, "paragraph"),
    [
      markdownLink("Docs", SITE_PATHS.docs, origin),
      markdownLink("View on GitHub", EXTERNAL_LINKS.github, origin),
    ].join(" · "),
    HOME_FOUNDATION.facts.map((fact) => "- " + markdownText(fact)).join("\n"),
    HOME_STEPS.map(
      (step, index) =>
        `${index + 1}. **${markdownText(step.title)}** ${markdownText(step.body)}`,
    ).join("\n"),
  ]);
}
