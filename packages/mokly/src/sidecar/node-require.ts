import { existsSync } from "node:fs";
import type { LoadFnOutput, LoadHookContext } from "node:module";

/** Whether a `require` asks for the module. Node lists its own conditions before custom ones. */
export function required(conditions: Iterable<string>): boolean {
  const [first] = conditions;
  return first === "require";
}

/**
 * Keep the native `require` of a CommonJS module that an `import` loads. When a
 * hook gives the source, a release without `mixedLoadHooksSupported` otherwise
 * looks up its packages before any hook runs. Without a source, Node uses the
 * native one. The native one skips asynchronous loaders of the project, and it
 * cannot load a module that only a hook knows, without a file.
 */
export function nativeRequire(
  url: string,
  { conditions }: LoadHookContext,
  loaded: LoadFnOutput,
): LoadFnOutput {
  const { format, source } = loaded;
  return format === "commonjs" &&
    source != null &&
    !required(conditions) &&
    url.startsWith("file:") &&
    existsSync(new URL(url))
    ? { ...loaded, format: "commonjs-sync" }
    : loaded;
}
