import type { JSXAttribute, JSXOpeningElement } from "@babel/types";

import type { StoryBodyEdits } from "./story-body-edits.js";

/** The expression for the property that marks props whose key came from `passSpreadKeys`. */
export const spreadKeyMark = 'globalThis.Symbol.for("mokly.spread-key")';

/** The compilers read a quoted value with a line break in different ways, so it stays as it is. */
function plainKey(attribute: JSXAttribute): boolean {
  const { value } = attribute;
  return value?.type === "StringLiteral"
    ? !/[\n\r\u2028\u2029]/u.test(value.value)
    : value?.type === "JSXExpressionContainer" &&
        value.expression.type !== "JSXEmptyExpression";
}

/**
 * The keys of an element that has one after a spread. Compilers send such an
 * element to `createElement`, past the JSX shim.
 */
export function spreadKeys({ attributes }: JSXOpeningElement): JSXAttribute[] {
  const keys: JSXAttribute[] = [];
  let spread = false;
  let follows = false;
  for (const attribute of attributes) {
    if (attribute.type === "JSXSpreadAttribute") spread = true;
    else if (attribute.name.name === "key") {
      keys.push(attribute);
      follows ||= spread;
    }
  }
  return follows && keys.every(plainKey) ? keys : [];
}

/**
 * Turn the keys of such an element into spreads at the same place, so that the
 * element reaches the shim, and a later key still wins.
 */
export function passSpreadKeys(
  edits: StoryBodyEdits,
  element: JSXOpeningElement,
): void {
  for (const { name, value } of spreadKeys(element)) {
    const assign = edits.token("=", name.end!, value!.start!);
    edits.replace(name.start!, name.end!, "{...{key");
    edits.replace(assign.start, assign.end, ":(");
    const close = `),[${spreadKeyMark}]:true}}`;
    if (value!.type === "StringLiteral") {
      edits.replace(
        value!.start!,
        value!.end!,
        JSON.stringify(value!.value) + close,
      );
    } else {
      edits.replace(value!.start!, value!.start! + 1, "");
      edits.replace(value!.end! - 1, value!.end!, close);
    }
  }
}
