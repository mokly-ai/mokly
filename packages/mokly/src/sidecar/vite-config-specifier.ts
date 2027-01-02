import type { ResolveHookContext } from "node:module";
import { getCallSites } from "node:util";

/** The start of each name that Mokly gives Node in place of the one of an author. */
export const namespace = "vite-module-runner:import-meta-resolve/v1/";

/** An import of a config as its author wrote it. */
interface AuthoredImport {
  specifier: string;
  context: ResolveHookContext;
  /** Whether the config asked for the address alone, without a load of the module. */
  lookup?: boolean;
}

/**
 * Pass the author's parent URL to Node with the original import conditions. `lookup` marks an
 * `import.meta.resolve`. The result of an earlier call stays as it is.
 */
export function viteConfigSpecifier(
  specifier: string,
  parent: string,
  lookup = false,
): string {
  return specifier.startsWith(namespace)
    ? specifier
    : namespace + JSON.stringify([specifier, parent, lookup]);
}

/** The import that `viteConfigSpecifier` passed to Node, or the import itself. */
export function authoredImport(
  specifier: string,
  context: ResolveHookContext,
): AuthoredImport {
  if (specifier.startsWith(namespace)) {
    const request: unknown = JSON.parse(specifier.slice(namespace.length));
    if (
      Array.isArray(request) &&
      typeof request[0] === "string" &&
      typeof request[1] === "string"
    )
      return {
        specifier: request[0],
        context: { ...context, parentURL: request[1] },
        lookup: request[2] === true,
      };
  }
  return { specifier, context };
}

/**
 * Whether a native `import.meta.resolve` started the lookup of Node that runs now. It asks for the
 * address alone, and only the calls inside Node tell it from an import. Node 26 has its own one.
 */
export function resolvesAddress(): boolean {
  const calls = getCallSites(20);
  const internal = ({ scriptName }: { scriptName: string }) =>
    scriptName.startsWith("node:");
  const inner = calls.slice(calls.findIndex(internal));
  const end = inner.findIndex((call) => !internal(call));
  const node = inner.slice(0, end < 0 ? undefined : end);
  return (
    node.some(({ scriptName }) =>
      scriptName.endsWith("/initialize_import_meta"),
    ) || node.at(-1)?.functionName === "resolve"
  );
}
