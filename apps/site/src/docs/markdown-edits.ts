import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { markdownToMdast, type MdastNode } from "satteri";

import {
  markdownSpan,
  quotePrefixEnd,
  type Edit,
  type MarkdownContext,
  type MarkdownSpan,
} from "./markdown-span.js";

export type RewriteHref = (href: string) => string;
type DestinationNode = Extract<
  MdastNode,
  { type: "link" | "image" | "definition" }
>;

function matchesDestination(node: DestinationNode, tail: string): boolean {
  const example =
    node.type === "definition"
      ? "[link]: " + tail.trimEnd()
      : "[link](" + tail + ")";
  const [block] = markdownToMdast(example).children;
  const link = block?.type === "paragraph" ? block.children[0] : block;
  return (
    (link?.type === "link" || link?.type === "definition") &&
    link.position?.end.offset === example.length &&
    link.url === node.url &&
    link.title === node.title
  );
}

/** Find the destination within a parsed link, image or link definition. */
export function destinationEdit(
  node: DestinationNode,
  source: string,
  start: number,
  end: number,
  replacement: string,
  context: MarkdownContext,
): Edit | undefined {
  const labelEnd =
    node.type === "link"
      ? node.children.at(-1)?.position?.end.offset
      : undefined;
  const label = labelEnd ?? start;
  const definition = node.type === "definition";
  const span = markdownSpan(source, label, definition ? end : end - 1, context);
  const syntax = span.text;
  const delimiter = definition ? /\]:\s*/gu : /\]\(\s*/gu;
  const candidates = [...syntax.matchAll(delimiter)];
  for (const match of candidates) {
    const at = match.index + match[0].length;
    const tail = syntax.slice(at);
    const angle = tail.startsWith("<");
    const raw = angle
      ? /^<((?:\\.|[^\\>])*)>/u.exec(tail)?.[1]
      : /^\S+/u.exec(tail)?.[0];
    if (!raw) continue;
    // The same delimiter can appear inside an image label or a link title.
    if (
      (candidates.length > 1 || raw !== node.url) &&
      !matchesDestination(node, tail)
    ) {
      continue;
    }
    const from = at + Number(angle);
    const value = replacement.replace(
      /&(?=(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);)/giu,
      "&amp;",
    );
    return span.replace(
      from,
      from + raw.length,
      value.replace(angle ? /[\\<>]/gu : /[\\()]/gu, "\\$&"),
    );
  }
  return undefined;
}

function keepsParagraph(
  source: string,
  edits: readonly Edit[],
  context: MarkdownContext,
): boolean {
  const paragraph = context.paragraph;
  if (!paragraph) return true;
  const { start, end } = paragraph;
  const localEdits = edits
    .filter((edit) => edit.start >= start && edit.end <= end)
    .map((edit) => ({
      start: edit.start - start,
      end: edit.end - start,
      replacement: edit.replacement,
    }));
  const edited = applyEdits(source.slice(start, end), localEdits);
  const span = markdownSpan(edited, 0, edited.length, context);
  const [block, next] = markdownToMdast(span.text, {
    features: { gfm: true },
  }).children;
  return block?.type === "paragraph" && next === undefined;
}

function commentEdit(
  source: string,
  start: number,
  end: number,
  context: MarkdownContext,
  edits: readonly Edit[],
): Edit {
  const removal = { start, end, replacement: "" };
  const marker = { start, end, replacement: "<!-- -->" };
  const lineStart = source.lastIndexOf("\n", start - 1) + 1;
  const contentStart = quotePrefixEnd(source, lineStart, context.quoteDepth);

  if (!/^[ \t]*$/u.test(source.slice(contentStart, start))) {
    return keepsParagraph(source, [...edits, removal], context)
      ? removal
      : marker;
  }

  const lineEnding = /^[ \t]*(?:\r?\n|$)/u.exec(source.slice(end))?.[0];
  if (
    lineEnding !== undefined &&
    /^[ \t\r\n]*$/u.test(
      applyEdits(
        source.slice(0, start),
        edits.filter((edit) => edit.end <= start),
      ),
    )
  ) {
    return { start: lineStart, end: end + lineEnding.length, replacement: "" };
  }
  return marker;
}

function htmlDestinationEdit(
  source: MarkdownSpan,
  start: number,
  end: number,
  href: string,
): Edit | undefined {
  const raw = source.text.slice(start, end);
  const prefix = /^[^\s=]+[ \t\r\n\f]*=[ \t\r\n\f]*/u.exec(raw)?.[0];
  if (!prefix) return undefined;
  const from = start + prefix.length;
  const delimiter = source.text.charAt(from);
  const quoted = delimiter === '"' || delimiter === "'";
  const quote = delimiter === "'" ? "'" : '"';
  const value = href
    .replaceAll("&", "&amp;")
    .replaceAll(quote, quote === "'" ? "&#39;" : "&quot;");
  return source.replace(
    from + Number(quoted),
    end - Number(quoted),
    quoted ? value : '"' + value + '"',
  );
}

export function htmlEdits(
  source: string,
  start: number,
  end: number,
  rewrite: RewriteHref,
  edits: Edit[],
  context: MarkdownContext,
): void {
  const sourceSpan = markdownSpan(source, start, end, context);

  function visit(node: DefaultTreeAdapterMap["node"]): void {
    const position = node.sourceCodeLocation;
    if (
      node.nodeName === "#comment" &&
      position &&
      sourceSpan.text.startsWith("<!--", position.startOffset)
    ) {
      edits.push(
        commentEdit(
          source,
          sourceSpan.startAt(position.startOffset),
          sourceSpan.endAt(position.endOffset),
          context,
          edits,
        ),
      );
    }
    if ("tagName" in node) {
      const name =
        node.tagName === "a"
          ? "href"
          : node.tagName === "img"
            ? "src"
            : undefined;
      if (name) {
        const attribute = node.attrs.find(
          (attribute) => attribute.name === name,
        );
        const span = node.sourceCodeLocation?.attrs?.[name];
        if (attribute && span) {
          const href = rewrite(attribute.value);
          if (href !== attribute.value) {
            const edit = htmlDestinationEdit(
              sourceSpan,
              span.startOffset,
              span.endOffset,
              href,
            );
            if (edit) edits.push(edit);
          }
        }
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(visit);
    if ("content" in node) visit(node.content);
  }
  visit(parseFragment(sourceSpan.text, { sourceCodeLocationInfo: true }));
}

export function applyEdits(source: string, edits: Edit[]): string {
  let output = "";
  let cursor = 0;
  for (const edit of edits.sort((left, right) => left.start - right.start)) {
    output += source.slice(cursor, edit.start) + edit.replacement;
    cursor = edit.end;
  }
  return output + source.slice(cursor);
}
