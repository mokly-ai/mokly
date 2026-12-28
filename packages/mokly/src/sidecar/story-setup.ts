import type * as Csf from "storybook/internal/csf";

import type { Generation } from "./bundle.js";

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
  /** The ids that the nested renders of its hooks took. */
  nestedIds: ReadonlySet<string>;
}

let activeSetup: ActiveSetup | undefined;
const failures = new WeakMap<Generation, Map<string | undefined, unknown>>();

/**
 * Run the `beforeAll` hooks of a Storybook folder, or of stories without one.
 * `nestedIds` holds the ids of the nested renders of one story render. The hooks
 * take ids in it, and each later story of the setup starts with the same ids.
 */
export async function setupStories(
  generation: Generation,
  folder: string | undefined,
  hooks: readonly Csf.BeforeAll[],
  nestedIds: Set<string>,
): Promise<void> {
  const generationFailures = failures.get(generation);
  if (generationFailures?.has(folder)) throw generationFailures.get(folder);
  if (
    activeSetup?.generation.deref() === generation &&
    activeSetup.folder === folder
  ) {
    for (const id of activeSetup.nestedIds) nestedIds.add(id);
    return;
  }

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
      if (cleanup) cleanups.push(cleanup);
    }
    activeSetup = {
      generation: new WeakRef(generation),
      folder,
      cleanups,
      nestedIds: new Set(nestedIds),
    };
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
