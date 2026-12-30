import { AsyncResource } from "node:async_hooks";

import type * as Csf from "storybook/internal/csf";

import type { Generation } from "./bundle.js";
import { copyRecords, type RenderRecords } from "./render-session.js";

interface SetupAnnotations {
  beforeAll?: Csf.BeforeAll | Csf.BeforeAll[];
  default?: Pick<SetupAnnotations, "beforeAll">;
}

export function previewSetupHooks(
  csf: typeof Csf,
  rendererDefaults: SetupAnnotations,
  preview: unknown,
  annotations: unknown,
): Csf.BeforeAll[] {
  const configured = csf.isPreview(preview)
    ? [...(preview.input.addons ?? []), preview.input]
    : [rendererDefaults, annotations];
  const sources: unknown[] = [...csf.getCoreAnnotations(), ...configured];
  return sources.flatMap((source) => {
    const config = source as SetupAnnotations | undefined;
    const hooks = config?.default?.beforeAll ?? config?.beforeAll;
    return Array.isArray(hooks) ? hooks : hooks ? [hooks] : [];
  });
}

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

export async function drainCleanups(cleanups: Csf.CleanupCallback[]) {
  let firstFailure: { error: unknown } | undefined;
  while (cleanups.length) {
    const cleanup = cleanups.pop()!;
    try {
      await cleanup();
    } catch (error) {
      firstFailure ??= { error };
    }
  }
  return firstFailure;
}
