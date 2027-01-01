import { types } from "node:util";

import type * as Storybook from "@storybook/react";

import { SidecarError } from "./errors.js";

type Loader = NonNullable<
  ReturnType<typeof Storybook.setProjectAnnotations>["loaders"]
>[number];
export type Loaders = Loader | readonly Loader[];

/** How many loaders of failed stories still run in this process. */
let late = 0;

/** Read loaders as Storybook does. */
export function list(loaders: Loaders): readonly Loader[] {
  return Array.isArray(loaders) ? loaders : [loaders as Loader];
}

/**
 * Add the promises of the loaders to `started`. Storybook gets each result as it is. A
 * loader can replace a later one of its list, so each wrapper reads the list when it runs.
 */
export function followLoaders(
  loaders: readonly Loader[],
  started: Promise<unknown>[],
): Loader[] {
  return Array.from(loaders, (_, index) => (context) => {
    const loader = loaders[index]!;
    const result: unknown = loader(context);
    if (isPlainPromise(result)) started.push(result);
    return result as ReturnType<Loader>;
  });
}

/** Whether `then` of a promise runs no code of its author, as for an `async` function. */
function isPlainPromise(value: unknown): value is Promise<unknown> {
  return (
    types.isPromise(value) &&
    Object.getPrototypeOf(value) === Promise.prototype &&
    !Object.hasOwn(value, "constructor")
  );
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
