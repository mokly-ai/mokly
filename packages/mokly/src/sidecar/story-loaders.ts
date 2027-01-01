import type * as Storybook from "@storybook/react";

import type { RenderStoryResult } from "../generated/sidecar/RenderStoryResult.js";

import { SidecarError } from "./errors.js";

type Loaders = NonNullable<
  ReturnType<typeof Storybook.setProjectAnnotations>["loaders"]
>;

/**
 * The loaders that run now. Storybook starts the loaders of a level together, and does
 * not wait for the others when one fails.
 */
const running = new Set<Promise<unknown>>();
/** Why the last story failed that no loader of an earlier story could change. */
let failure: string | undefined;

/** Follow each loader until it ends. */
export function followLoaders(loaders: Loaders): Loaders {
  return [loaders].flat().map((loader) => (context) => {
    const work = Promise.resolve(loader(context));
    const end = () => running.delete(work);
    running.add(work);
    work.then(end, end);
    return work;
  });
}

/** Ask for a fresh process while a loader of an earlier story still runs in this one. */
export function refuseLateLoaders(): void {
  if (running.size) throw lateLoader();
}

/**
 * Render a story. Beside a loader of an earlier story, only the same failure counts, so
 * stories that fail for one reason share a process.
 */
export async function withoutLateLoaders(
  render: () => Promise<RenderStoryResult>,
): Promise<RenderStoryResult> {
  if (!running.size) {
    const result = await render();
    failure = "reason" in result ? result.reason : undefined;
    return result;
  }
  const result = await render().catch(() => undefined);
  if (result && "reason" in result && result.reason === failure) return result;
  throw lateLoader();
}

function lateLoader(): SidecarError {
  return new SidecarError(
    "fresh-worker-required",
    "a loader of an earlier story still runs",
  );
}
