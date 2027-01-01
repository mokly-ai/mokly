import { types } from "node:util";

import type * as Storybook from "@storybook/react";

import { SidecarError } from "./errors.js";

export type Loaders = NonNullable<
  ReturnType<typeof Storybook.setProjectAnnotations>["loaders"]
>;

/** How many loaders of failed stories still run in this process. */
let late = 0;

/** Add the promise of each loader to `started`. Storybook gets each result as it is. */
export function followLoaders(
  loaders: Loaders,
  started: Promise<unknown>[],
): Loaders {
  return [loaders].flat().map((loader) => (context) => {
    const result: unknown = loader(context);
    if (
      types.isPromise(result) &&
      Object.getPrototypeOf(result) === Promise.prototype
    )
      started.push(result);
    return result as ReturnType<typeof loader>;
  });
}

/**
 * Count the loaders of a failed story until they end. Storybook starts the loaders of a
 * level together, and does not wait for the others when one fails.
 */
export function countLateLoaders(started: readonly Promise<unknown>[]): void {
  const end = () => {
    late--;
  };
  for (const loader of started) {
    late++;
    // A loader can give its promise another `then`, which only Storybook calls.
    Promise.prototype.then.call(loader, end, end);
  }
}

/** Ask for a fresh process while a loader of a failed story still runs in this one. */
export function refuseLateLoaders(): void {
  if (late)
    throw new SidecarError(
      "fresh-worker-required",
      "a loader of a failed story still runs",
    );
}
