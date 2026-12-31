import type { LoadFnOutput, LoadHookContext } from "node:module";

/** Whether a `require` asks for the module. Node lists its own conditions before custom ones. */
export function required(conditions: Iterable<string>): boolean {
  const [first] = conditions;
  return first === "require";
}

/**
 * Keep the native `require` of a CommonJS module that an `import` loads. When a
 * hook gives the source, Node before 22.24 and 24.12 otherwise looks up its
 * packages before any hook runs. Without a source, Node uses the native one.
 */
export function nativeRequire(
  { conditions }: LoadHookContext,
  loaded: LoadFnOutput,
): LoadFnOutput {
  const { format, source } = loaded;
  return format === "commonjs" && source != null && !required(conditions)
    ? { ...loaded, format: "commonjs-sync" }
    : loaded;
}
