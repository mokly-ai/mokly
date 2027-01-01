import type { ResolveHookContext } from "node:module";

const namespace = "vite-module-runner:import-meta-resolve/v1/";

/** An import of a config as its author wrote it. */
interface AuthoredImport {
  specifier: string;
  context: ResolveHookContext;
  /** Whether the config asked for the address alone, without a load of the module. */
  lookup?: boolean;
}

/**
 * Pass the author's parent URL to Node with the original import conditions. `lookup` marks an
 * `import.meta.resolve`.
 */
export function viteConfigSpecifier(
  specifier: string,
  parent: string,
  lookup = false,
): string {
  return namespace + JSON.stringify([specifier, parent, lookup]);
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
