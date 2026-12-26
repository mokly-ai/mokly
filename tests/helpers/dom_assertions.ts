/**
 * Assertions on DOM nodes for the tests of the viewer and of the app. Node's
 * own assertions format each side of a failed comparison, and a happy-dom node
 * formats its whole window, which runs out of memory. These compare nodes
 * by identity and describe each in a few words. The tests of `@mokly/ui`
 * have their own helpers in `packages/ui/tests/dom-assertions.ts`.
 */

import assert from "node:assert/strict";

/** A few words for a node: its tag, id, classes, and text. */
function describeNode(node: Node | null | undefined): string {
  if (!node) return String(node);
  if (!(node instanceof Element)) return node.nodeName;
  const id = node.id ? `#${node.id}` : "";
  const classes = [...node.classList].map((name) => `.${name}`).join("");
  const text = (node.textContent ?? "").trim().replace(/\s+/gu, " ");
  return `<${node.localName}${id}${classes}>${text ? ` "${text.slice(0, 40)}"` : ""}`;
}

/**
 * Assert that `actual` is the node `expected`, or the same absent value: `null`
 * matches `null` only.
 */
export function assertSameElement(
  actual: Node | null | undefined,
  expected: Node | null | undefined,
  message?: string,
): void {
  if (actual === expected) return;
  assert.fail(
    `${message === undefined ? "" : `${message}: `}expected ${describeNode(expected)}, got ${describeNode(actual)}`,
  );
}

/** Assert that `actual` is not the node `unexpected`. */
export function assertNotSameElement(
  actual: Node | null | undefined,
  unexpected: Node | null | undefined,
  message?: string,
): void {
  if (actual !== unexpected) return;
  assert.fail(
    `${message === undefined ? "" : `${message}: `}expected another node than ${describeNode(unexpected)}`,
  );
}
