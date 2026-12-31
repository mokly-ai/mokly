import { builtinModules } from "node:module";
import path from "node:path";

import type { OnResolveResult, PluginBuild, ResolveResult } from "esbuild";

import type { BaseCopies } from "./base-copies.js";
import { detail } from "./errors.js";
import { importPath, resolveImport } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";
import { resolutionRequest } from "./resolution-request.js";

export const nodeImportDiagnostic = Symbol("live Node import");

const builtinPatterns = ["node:", `(?:${builtinModules.join("|")})$`];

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
  const aliases = Object.entries(paths.settings.aliases).sort(
    ([a], [b]) => b.length - a.length,
  );
  const aliasPatterns = aliases.map(
    ([name]) => `${name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?:/|$)`,
  );
  const filter = new RegExp(
    `^(?:${[...builtinPatterns, ...aliasPatterns].join("|")})`,
  );
  build.onResolve({ filter }, async (args) => {
    if (args.pluginData !== undefined) return;
    const request = resolutionRequest(
      args.path,
      args.resolveDir,
      aliases,
      paths.configurationDirectory,
    );
    if (request.kind !== "builtin") return;
    const resolved = await resolveImport(paths, build, args.path, {
      importer: args.importer,
      kind: args.kind,
      namespace: args.namespace,
      resolveDir: args.resolveDir,
      pluginData: "repository-resolved",
    });
    if (!resolved.errors.length) return;
    const text = `browser compile cannot import Node built-in ${request.name}`;
    return nodeImports === "record"
      ? {
          path: request.name,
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
