import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";

import { followLoaders, list } from "./story-loaders.js";
import type { Loaders } from "./story-loaders.js";

type BeforeEach = NonNullable<
  ReturnType<typeof Storybook.setProjectAnnotations>["beforeEach"]
>;

interface StoryAnnotations {
  beforeEach?: BeforeEach;
  loaders?: Loaders;
  story?: StoryAnnotations;
}

/** Give the cleanups of the hooks of a story or its meta to `cleanups`. */
export function wrapStoryHooks(
  value: unknown,
  cleanups: Csf.CleanupCallback[],
): unknown {
  if (!isRecord(value)) return value;
  const { beforeEach, story } = value as StoryAnnotations;
  if (!beforeEach && !story?.beforeEach) return value;
  return copyWith(value, {
    ...(beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...(story?.beforeEach && {
      story: {
        ...story,
        beforeEach: wrapBeforeEach(story.beforeEach, cleanups),
      },
    }),
  });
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

/**
 * Give the promises of a story's loaders to `started`. A story that a copy could change
 * keeps its own loaders.
 */
export function followStoryLoaders(
  value: unknown,
  started: Promise<unknown>[],
): unknown {
  if (!isRecord(value) || !isPlain(value)) return value;
  const { loaders, story } = value as StoryAnnotations;
  const legacy = isRecord(story) && isPlain(story) ? story.loaders : undefined;
  if (!loaders && !legacy) return value;
  // Storybook reads the loaders of a story one time, with the iterator of the list.
  const follow = (own: Loaders) => followLoaders([...list(own)], started);
  return copyWith(value, {
    ...(loaders && { loaders: follow(loaders) }),
    ...(legacy && { story: copyWith(story!, { loaders: follow(legacy) }) }),
  });
}

/** Whether a copy reads the same as `value`: no accessor and no class. */
function isPlain(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return (
    (prototype === null ||
      prototype === Object.prototype ||
      prototype === Function.prototype) &&
    Reflect.ownKeys(value).every(
      (key) => "value" in Object.getOwnPropertyDescriptor(value, key)!,
    )
  );
}

function copyWith(value: object, overrides: StoryAnnotations): object {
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

function isRecord(value: unknown): value is object {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
  );
}
