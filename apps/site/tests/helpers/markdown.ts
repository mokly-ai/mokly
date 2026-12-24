import assert from "node:assert/strict";

import type { MdastNode } from "satteri";

type Link = Extract<MdastNode, { type: "link" }>;

export function markdownLinks(node: MdastNode): Link[] {
  if (node.type === "link") return [node];
  return "children" in node ? node.children.flatMap(markdownLinks) : [];
}

export function absoluteUrl(destination: string): URL {
  const url = URL.parse(destination);
  assert.ok(
    url,
    `Expected an absolute URL, got ${JSON.stringify(destination)}`,
  );
  return url;
}

/** Every node of `type` in document order. */
export function markdownNodes<Type extends MdastNode["type"]>(
  node: MdastNode,
  type: Type,
): Extract<MdastNode, { type: Type }>[] {
  const own =
    node.type === type ? [node as Extract<MdastNode, { type: Type }>] : [];
  const children =
    "children" in node
      ? node.children.flatMap((child) => markdownNodes(child, type))
      : [];
  return [...own, ...children];
}

/** The text that a reader sees in `node`, with spaces between the blocks. */
export function markdownPlainText(node: MdastNode): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  if (!("children" in node)) return "";
  const inline = [
    "emphasis",
    "heading",
    "link",
    "paragraph",
    "strong",
    "tableCell",
  ];
  const separator = inline.includes(node.type) ? "" : " ";
  return node.children.map(markdownPlainText).join(separator);
}
