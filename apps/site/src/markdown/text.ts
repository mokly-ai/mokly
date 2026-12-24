/**
 * Markdown text for the site's Markdown copies: a value that the site renders
 * as plain text, escaped for the place where a copy writes it, so a title,
 * a description or a table cell cannot become Markdown syntax.
 */

/** Where a copy writes a text value. */
export type MarkdownContext = "inline" | "heading" | "paragraph";

/**
 * Escape `text` for `context`: inline text, the text of a heading line, or
 * the text that starts a paragraph.
 */
export function markdownText(
  text: string,
  context: MarkdownContext = "inline",
): string {
  const escaped = text.replace(
    /[\\[\]*_`~<|]|&(?=(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);)/giu,
    "\\$&",
  );
  if (context === "heading") {
    return escaped.replace(/(^|[ \t])(#+)(?=[ \t]*$)/u, "$1\\$2");
  }
  if (context === "paragraph") {
    return escaped
      .replace(/^([ \t]*)([>#]|[+-](?=[ \t]|$)|-(?=-))/u, "$1\\$2")
      .replace(/^([ \t]*\d{1,9})([.)])(?=[ \t]|$)/u, "$1\\$2")
      .replace(/^[ \t]+/u, (indent) =>
        indent.replaceAll(" ", "&#32;").replaceAll("\t", "&#9;"),
      );
  }
  return escaped;
}

/**
 * A Markdown link to `href` with the label `text`. A root-relative `href`
 * becomes an absolute URL on `origin`; another URL stays as it is.
 */
export function markdownLink(
  text: string,
  href: string,
  origin: string,
): string {
  const target =
    href.startsWith("/") && !href.startsWith("//")
      ? new URL(href, `${origin}/`).href
      : href;
  return `[${markdownText(text)}](${target})`;
}

/** Join Markdown blocks with one blank line and end with one newline. */
export function markdownDocument(blocks: readonly string[]): string {
  return blocks.join("\n\n") + "\n";
}
