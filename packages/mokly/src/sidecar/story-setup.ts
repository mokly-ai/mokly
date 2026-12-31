import { AsyncResource } from "node:async_hooks";

import type * as Csf from "storybook/internal/csf";

import type { Generation } from "./bundle.js";
import { copyRecords, type RenderRecords } from "./render-session.js";
import { drainCleanups } from "./story-hooks.js";

interface ActiveSetup {
  generation: WeakRef<Generation>;
  folder: string | undefined;
  cleanups: Csf.CleanupCallback[];
  records: RenderRecords;
}

let activeSetup: ActiveSetup | undefined;
const failures = new WeakMap<Generation, Map<string | undefined, unknown>>();

/**
 * Run the `beforeAll` hooks of a Storybook folder, or of stories without one, in
 * `session`. Return what the nested renders of the hooks recorded, from which
 * each story of the setup starts.
 */
export async function setupStories(
  generation: Generation,
  folder: string | undefined,
  hooks: readonly Csf.BeforeAll[],
  session: RenderRecords,
): Promise<RenderRecords> {
  const generationFailures = failures.get(generation);
  if (generationFailures?.has(folder)) throw generationFailures.get(folder);
  if (
    activeSetup?.generation.deref() === generation &&
    activeSetup.folder === folder
  )
    return activeSetup.records;

  const previous = activeSetup;
  activeSetup = undefined;
  if (previous) {
    const failure = await drainCleanups(previous.cleanups);
    if (failure) throw failure.error;
  }

  const cleanups: Csf.CleanupCallback[] = [];
  try {
    for (const hook of hooks) {
      const cleanup = await hook();
      // A cleanup runs before a later story, but it uses the session of its hook.
      if (cleanup) cleanups.push(AsyncResource.bind(cleanup));
    }
    const records = copyRecords(session);
    activeSetup = {
      generation: new WeakRef(generation),
      folder,
      cleanups,
      records,
    };
    return records;
  } catch (error) {
    if (generationFailures) generationFailures.set(folder, error);
    else failures.set(generation, new Map([[folder, error]]));
    await drainCleanups(cleanups);
    throw error;
  }
}
