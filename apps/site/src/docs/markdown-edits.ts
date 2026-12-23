import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { markdownToMdast, type MdastNode } from "satteri";

export type RewriteHref = (href: string) => string;
type DestinationNode = Extract<
  MdastNode,
  { type: "link" | "image" | "definition" }
>;

export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
}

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
): Edit | undefined {
  const labelEnd =
    node.type === "link"
      ? node.children.at(-1)?.position?.end.offset
      : undefined;
  const label = labelEnd ?? start;
  const definition = node.type === "definition";
  const syntax = source.slice(label, definition ? end : end - 1);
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
    const from = label + at + Number(angle);
    const value = replacement.replace(
      /&(?=(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);)/giu,
      "&amp;",
    );
    return {
      start: from,
      end: from + raw.length,
      replacement: value.replace(angle ? /[\\<>]/gu : /[\\()]/gu, "\\$&"),
    };
  }
  return undefined;
}

export function htmlEdits(
  source: string,
  start: number,
  end: number,
  rewrite: RewriteHref,
  edits: Edit[],
): void {
  function visit(node: DefaultTreeAdapterMap["node"]): void {
    const position = node.sourceCodeLocation;
    if (
      node.nodeName === "#comment" &&
      position &&
      source.startsWith("<!--", start + position.startOffset)
    ) {
      edits.push({
        start: start + position.startOffset,
        end: start + position.endOffset,
        replacement: "",
      });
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
            const value = href
              .replaceAll("&", "&amp;")
              .replaceAll('"', "&quot;");
            edits.push({
              start: start + span.startOffset,
              end: start + span.endOffset,
              replacement: name + '="' + value + '"',
            });
          }
        }
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(visit);
    if ("content" in node) visit(node.content);
  }
  visit(
    parseFragment(source.slice(start, end), { sourceCodeLocationInfo: true }),
  );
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
