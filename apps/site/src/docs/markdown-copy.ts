import { readFileSync } from "node:fs";

import { POLICIES } from "../legal.js";
import { canonicalUrl } from "../metadata.js";
import { SITE_PATHS } from "../navigation.js";

import { copyMarkdownBody } from "./markdown-source.js";
import type { DocsPage, DocsSection } from "./pages.js";
import { repositoryRelative, rewriteHref } from "./reference.js";

type CopyPage = Pick<DocsPage, "description" | "kind" | "source" | "title">;

/** The copy advertised in the HTML head and in the agent index. */
export function markdownCopyPath(route: string): string {
  return route + "index.md";
}

function copyHref(href: string, page: CopyPage, origin: string): string {
  try {
    const target =
      page.kind === "reference"
        ? rewriteHref(href, repositoryRelative(page.source))
        : href;
    if (!target.startsWith("/") || target.startsWith("//")) return target;
    const url = URL.parse(target, origin);
    return url?.origin === origin ? url.href : href;
  } catch {
    return href;
  }
}

export function markdownCopy(
  page: CopyPage,
  source: string,
  origin: string,
): string {
  const body = copyMarkdownBody(source, page.kind === "reference", (href) =>
    copyHref(href, page, origin),
  );
  const copy = ["# " + page.title, page.description, body].join("\n\n");
  return copy.endsWith("\n") ? copy : copy + "\n";
}

export function readMarkdownCopy(page: DocsPage, origin: string): string {
  return markdownCopy(page, readFileSync(page.source, "utf8"), origin);
}

export function markdownFull(
  pages: readonly DocsPage[],
  origin: string,
): string {
  return pages.map((page) => readMarkdownCopy(page, origin)).join("\n");
}

const MORE = [
  { label: "Pricing", route: SITE_PATHS.pricing },
  { label: "Changelog", route: SITE_PATHS.changelog },
  ...Object.values(POLICIES),
];

export function markdownIndex(
  sections: readonly DocsSection[],
  description: string,
  origin: string,
): string {
  return [
    "# Mokly",
    "",
    "> " + description,
    "",
    "Run `npx mokly skills install` to add Mokly skills to your coding agent.",
    "",
    ...sections.flatMap(({ title, pages }) => [
      "## " + title,
      "",
      ...pages.map(
        (page) =>
          `- [${page.title}](${canonicalUrl(markdownCopyPath(page.route), origin)}): ${page.description}`,
      ),
      "",
    ]),
    "## More",
    "",
    ...MORE.map(
      ({ label, route }) => `- [${label}](${canonicalUrl(route, origin)})`,
    ),
    "",
  ].join("\n");
}
