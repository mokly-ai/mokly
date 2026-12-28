import type { ReactElement } from "react";

import type { SlotPlacement } from "../authoring/supplied-slots.js";

export const storyInvocation = Symbol("mokly.story-use");

export interface Invocation {
  type: object;
  key: unknown;
  source: unknown;
  slots: readonly SlotPlacement[];
  replaced?: boolean;
  /** The author's error of the read of the props, which the next render throws. */
  failure?: { error: unknown } | undefined;
}

export type Props = Record<string, unknown> & {
  [storyInvocation]?: Invocation;
};
export type Element = ReactElement<Props>;
export type CreateElement = (
  type: Element["type"],
  props: Props,
  key?: unknown,
) => Element;
export type CreateSuppliedElement = (
  type: Element["type"],
  props: Props,
  key?: unknown,
  original?: Element,
) => Element;

export function invocation(value: unknown): Invocation | undefined {
  const use =
    value && typeof value === "object"
      ? (value as Props)[storyInvocation]
      : undefined;
  return use?.replaced ? undefined : use;
}
