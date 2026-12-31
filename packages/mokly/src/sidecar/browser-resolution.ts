import { isBuiltin } from "node:module";
import path from "node:path";

import type { OnResolveResult, PluginBuild, ResolveResult } from "esbuild";

import type { BaseCopies } from "./base-copies.js";
import { detail } from "./errors.js";
import { importPath, resolveImport } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";

export const nodeImportDiagnostic = Symbol("live Node import");

export function disabledBrowserModule(resolved: ResolveResult): boolean {
  return (
    !resolved.errors.length &&
    !resolved.external &&
    resolved.namespace === "" &&
    resolved.path !== ""
  );
}

export function browserResolution(
  build: PluginBuild,
  paths: ModulePaths,
  copies: BaseCopies,
  nodeImports: "record" | "reject",
): void {
  const peers = new Map<string, Promise<OnResolveResult>>();
  const peer = async (name: string): Promise<OnResolveResult> => {
    try {
      const resolved = await resolveImport(paths, build, name, {
        resolveDir: paths.configurationDirectory,
        kind: "import-statement",
        pluginData: "consumer-peer",
      });
      if (resolved.errors.length) return { errors: resolved.errors };
      if (resolved.external || !path.isAbsolute(resolved.path))
        throw new Error(`browser compile cannot load ${name} as a React peer`);
      return {
        path: copies.resolved(await importPath(paths, name, resolved)),
        sideEffects: resolved.sideEffects,
        suffix: resolved.suffix,
      };
    } catch (error) {
      return { errors: [{ text: detail(error) }] };
    }
  };
  build.onResolve({ filter: /^react(?:-dom)?(?:\/.*)?$/ }, (args) => {
    if (args.pluginData === "consumer-peer") return;
    let resolved = peers.get(args.path);
    if (!resolved) {
      resolved = peer(args.path);
      peers.set(args.path, resolved);
    }
    return resolved;
  });
  build.onResolve({ filter: /^[^./]/ }, async (args) => {
    if (args.pluginData !== undefined || !isBuiltin(args.path)) return;
    const resolved = await resolveImport(paths, build, args.path, {
      importer: args.importer,
      kind: args.kind,
      namespace: args.namespace,
      resolveDir: args.resolveDir,
      pluginData: "repository-resolved",
    });
    if (!resolved.errors.length) return;
    const text = `browser compile cannot import Node built-in ${args.path}`;
    return nodeImports === "record"
      ? {
          path: args.path,
          external: true,
          warnings: [
            {
              text,
              detail: { kind: nodeImportDiagnostic, importer: args.importer },
            },
          ],
        }
      : {
          errors: [{ text }],
        };
  });
}
