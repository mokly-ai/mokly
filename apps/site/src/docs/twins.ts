/**
 * The Markdown twin of each documentation page, which a coding agent reads in
 * place of the page: the title as a level-one heading, the description under
 * it, and then the body. A guide or a cloud page keeps its authored body
 * without its frontmatter. A published protocol document takes the link
 * rewriting of its page. `docs/protocol/cloud/site-docs.md` fixes the format.
 */

import { readFileSync } from "node:fs";

import { readFrontmatter } from "./frontmatter.js";
import type { DocsPage } from "./pages.js";
import { referenceMarkdown, repositoryRelative } from "./reference.js";

/** The path of a page's twin: the route without its trailing slash, plus `.md`. */
export function twinRoute(route: string): string {
  if (!route.startsWith("/") || !route.endsWith("/") || route === "/") {
    throw new Error(`${route}: only a documentation route has a twin`);
  }
  return `${route.slice(0, -1)}.md`;
}

/** One twin: the title, the description, and then the body. */
export function twinDocument(
  title: string,
  description: string,
  body: string,
): string {
  return `# ${title}\n\n${description}\n\n${body.trim()}\n`;
}

/** The twin of a page, from the text of its Markdown source. */
export function markdownTwin(page: DocsPage, text: string): string {
  const body =
    page.kind === "reference"
      ? referenceMarkdown(text, repositoryRelative(page.source))
      : readFrontmatter(text, page.id).body;
  return twinDocument(page.title, page.description, body);
}

/** The twin of a page, read from its Markdown source. */
export function pageTwin(page: DocsPage): string {
  return markdownTwin(page, readFileSync(page.source, "utf8"));
}
