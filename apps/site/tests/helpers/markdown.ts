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
