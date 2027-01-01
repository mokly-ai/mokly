import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";

import { followLoaders } from "./story-loaders.js";
import type { Loaders } from "./story-loaders.js";

type BeforeEach = NonNullable<
  ReturnType<typeof Storybook.setProjectAnnotations>["beforeEach"]
>;

interface HookAnnotations {
  beforeEach?: BeforeEach;
  loaders?: Loaders;
  story?: Pick<HookAnnotations, "beforeEach" | "loaders">;
}

/**
 * Give the cleanups of a story's hooks to `cleanups`, and the promises of its loaders to
 * `started`. An object that a copy could change keeps its own loaders.
 */
export function wrapStoryHooks(
  value: unknown,
  cleanups: Csf.CleanupCallback[],
  started: Promise<unknown>[],
): unknown {
  if (!isRecord(value)) return value;
  const { beforeEach, story } = value as HookAnnotations;
  const plain = isPlain(value);
  const loaders = plain ? (value as HookAnnotations).loaders : undefined;
  const storyLoaders =
    plain && isRecord(story) && isPlain(story) && isSpreadable(story)
      ? story.loaders
      : undefined;
  if (!beforeEach && !loaders && !story?.beforeEach && !storyLoaders)
    return value;

  const overrides = {
    ...(beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...(loaders && { loaders: followLoaders(loaders, started) }),
    ...((story?.beforeEach || storyLoaders) && {
      story: {
        ...story,
        ...(story?.beforeEach && {
          beforeEach: wrapBeforeEach(story.beforeEach, cleanups),
        }),
        ...(storyLoaders && {
          loaders: followLoaders(storyLoaders, started),
        }),
      },
    }),
  };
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

/** Whether a copy reads the same as `value`: no accessor and no class. */
function isPlain(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return (
    (prototype === null ||
      prototype === Object.prototype ||
      prototype === Function.prototype) &&
    Object.values(Object.getOwnPropertyDescriptors(value)).every(
      (field) => "value" in field,
    )
  );
}

/** Whether a spread keeps each field of `value`. */
function isSpreadable(value: object): boolean {
  return Reflect.ownKeys(value).every((key) =>
    Object.prototype.propertyIsEnumerable.call(value, key),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
  );
}
