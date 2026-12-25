import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";

import { mergeableParameters } from "./story-parameters.js";

export type ProjectAnnotations = ReturnType<
  typeof Storybook.setProjectAnnotations
>;
type BeforeEach = NonNullable<ProjectAnnotations["beforeEach"]>;

interface Annotations {
  beforeEach?: BeforeEach;
  parameters?: unknown;
  story?: Annotations;
}

/** The meta or the story for one composition. A render collects its cleanups. */
export function storyInput(
  value: unknown,
  cleanups?: Csf.CleanupCallback[],
): unknown {
  if (!isRecord(value)) return value;
  const { story }: Annotations = value;
  const nested = story && inputOverrides(story, cleanups);
  const overrides = {
    ...inputOverrides(value, cleanups),
    ...(nested &&
      Object.keys(nested).length && { story: { ...story, ...nested } }),
  };
  if (!Object.keys(overrides).length) return value;
  const descriptors = {
    ...Object.getOwnPropertyDescriptors(value),
    ...Object.getOwnPropertyDescriptors(overrides),
  };
  const prototype = Object.getPrototypeOf(value);
  if (typeof value !== "function") return Object.create(prototype, descriptors);

  // A CSF 2 story must stay callable and keep its arity for argType inference.
  const render = value;
  function copied(this: unknown, ...args: unknown[]): unknown {
    return Reflect.apply(render, this, args);
  }
  return Object.defineProperties(
    Object.setPrototypeOf(copied, prototype),
    descriptors,
  );
}

function inputOverrides(
  { beforeEach, parameters }: Annotations,
  cleanups?: Csf.CleanupCallback[],
): Annotations {
  const mergeable = isRecord(parameters)
    ? mergeableParameters(parameters)
    : parameters;
  return {
    ...(cleanups &&
      beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...(mergeable !== parameters && { parameters: mergeable }),
  };
}

export function wrapBeforeEach(
  beforeEach: BeforeEach,
  cleanups: Csf.CleanupCallback[],
): BeforeEach {
  const hooks = Array.isArray(beforeEach) ? beforeEach : [beforeEach];
  return hooks.map((hook) => async (context) => {
    const cleanup = await hook(context);
    if (cleanup) cleanups.push(cleanup);
  });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
  );
}
