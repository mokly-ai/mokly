import type * as Csf from "storybook/internal/csf";

interface SetupAnnotations {
  beforeAll?: Csf.BeforeAll | Csf.BeforeAll[];
  default?: Pick<SetupAnnotations, "beforeAll">;
}

export function previewSetupHooks(
  csf: Pick<typeof Csf, "isPreview" | "getCoreAnnotations">,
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

export async function drainCleanups(
  cleanups: Csf.CleanupCallback[],
  { wait = true } = {},
) {
  let firstFailure: { error: unknown } | undefined;
  while (cleanups.length) {
    const cleanup = cleanups.pop()!;
    try {
      const result = cleanup();
      if (wait) await result;
      else if (result !== undefined)
        void Promise.resolve(result).catch(() => {});
    } catch (error) {
      firstFailure ??= { error };
    }
  }
  return firstFailure;
}
