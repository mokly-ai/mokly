import type { isValidElement } from "react";

import { innerType } from "./registry-paths.js";
import { mirroredType } from "./story-use-bindings.js";
import type { Element, Props } from "./story-use-invocation.js";

export type IsElement = typeof isValidElement;
export type DeclaredTypeName = (type: object) => string | undefined;

export interface StoryElementReader {
  isElement: IsElement;
  declaredName: DeclaredTypeName | undefined;
  /** The element that holds the props which the use read. */
  read?: ((element: Element) => Element) | undefined;
}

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

export function elementDescription(
  element: Element,
  { declaredName, read }: StoryElementReader,
) {
  const { type, key, props } = read ? read(element) : element;
  return {
    type: typeName(type, declaredName),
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

function typeName(type: unknown, declaredName?: DeclaredTypeName): string {
  const seen = new Set<object>();
  let declared: string | undefined;
  let current = type;
  while (current != null) {
    if (typeof current === "string") return current;
    if (typeof current === "symbol")
      return Symbol.keyFor(current) ?? current.description ?? "anonymous";
    if (typeof current !== "function" && typeof current !== "object") break;
    if (seen.has(current)) break;
    seen.add(current);
    declared ??= declaredName?.(current);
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
    const name = "name" in current ? current.name : undefined;
    if (typeof name === "string" && name && name !== "default") return name;
    current = innerType(current);
  }
  return declared ?? "anonymous";
}
