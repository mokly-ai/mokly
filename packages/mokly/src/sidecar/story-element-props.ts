import type { isValidElement } from "react";

import { innerType } from "./story-components.js";
import { mirroredType } from "./story-use-bindings.js";
import type { Element, Props } from "./story-use-invocation.js";

export type IsElement = typeof isValidElement;

export function storyElement(
  value: unknown,
  isElement: IsElement,
): Element | undefined {
  if (!value || typeof value !== "object") return;
  try {
    if (
      Object.getOwnPropertyDescriptor(value, "$$typeof")?.value &&
      isElement<Props>(value)
    )
      return value;
  } catch {
    return undefined;
  }
}

export function elementDescription({ type, key, props }: Element) {
  return {
    type: typeName(type),
    key,
    props: Object.fromEntries(
      dataPropEntries(props).filter(
        ([name]) => name !== "__moklySource" && name !== "__moklyKey",
      ),
    ),
  };
}

export function dataPropEntries(props: Record<string, unknown>) {
  return Object.entries(props).filter(
    ([, value]) => value !== undefined && typeof value !== "function",
  );
}

function typeName(type: unknown): string {
  const seen = new Set<object>();
  let current = type;
  while (current != null) {
    if (typeof current === "string") return current;
    if (typeof current === "symbol")
      return Symbol.keyFor(current) ?? current.description ?? "anonymous";
    if (typeof current !== "function" && typeof current !== "object") break;
    if (seen.has(current)) break;
    seen.add(current);
    const original = mirroredType(current);
    if (original !== undefined) {
      current = original;
      continue;
    }
    if (
      "displayName" in current &&
      typeof current.displayName === "string" &&
      current.displayName
    )
      return current.displayName;
    if ("name" in current && typeof current.name === "string" && current.name)
      return current.name;
    current = innerType(current);
  }
  return "anonymous";
}
