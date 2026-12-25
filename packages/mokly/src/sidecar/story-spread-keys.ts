import type { Comment, JSXElement, Node } from "@babel/types";

import type { StoryBodyEdits } from "./story-body-edits.js";
import type { JsxSource } from "./story-use-sites.js";

/** The classic runtime sends every element to `createElement`, so a module records all of its JSX or none. */
export function classicJsx(
  comments: readonly Comment[] | null | undefined,
): boolean {
  return !!comments?.some(({ value }) =>
    /@jsxRuntime\s+classic\b/u.test(value),
  );
}

/** Compilers send an element with a key after a spread to `createElement`, past the JSX shim. */
function keyAfterSpread({ openingElement }: JSXElement): boolean {
  let spread = false;
  for (const attribute of openingElement.attributes) {
    if (attribute.type === "JSXSpreadAttribute") spread = true;
    else if (spread && attribute.name.name === "key") return true;
  }
  return false;
}

/** Give such an element to the story use runtime with its authored location. */
export function recordSpreadKey(
  edits: StoryBodyEdits,
  node: JSXElement,
  parent: Node,
  helper: string,
  file: string,
): void {
  if (!keyAfterSpread(node)) return;
  const child =
    parent.type === "JSXElement" ||
    parent.type === "JSXFragment" ||
    parent.type === "JSXAttribute";
  const { line, column } = node.loc!.start;
  const source: JsxSource = {
    fileName: file,
    lineNumber: line,
    columnNumber: column + 1,
  };
  edits.wrap(
    node.start!,
    node.end!,
    `${child ? "{" : ""}${helper}.keyed(`,
    `,${JSON.stringify(source)})${child ? "}" : ""}`,
  );
}
