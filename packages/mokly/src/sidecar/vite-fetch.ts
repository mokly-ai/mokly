import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type {
  DevEnvironment,
  EnvironmentModuleGraph,
  ViteDevServer,
} from "vite";

import type { ViteFetchResult } from "../generated/sidecar/ViteFetchResult.js";

import { bareSpecifier } from "./specifier.js";
import { viteFailure } from "./vite-errors.js";
import { externalType, viteExternalFile } from "./vite-external.js";
import { recordViteInput } from "./vite-inputs.js";
import {
  resolveViteJsxSource,
  resolveViteLibrary,
} from "./vite-module-resolve.js";
import { keepFailedReports, keepViteReports } from "./vite-nested-inputs.js";
import { keepViteLookups } from "./vite-owner-aliases.js";
import type { VitePluginReports } from "./vite-plugin-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { ViteStylesheetValues } from "./vite-stylesheet-values.js";
import {
  viteEntry,
  viteFile,
  viteId,
  viteImporter,
  viteUrl,
  ViteVirtualImporters,
} from "./vite-urls.js";

export type ViteFetch = (
  url: string,
  importer?: string,
) => Promise<ViteFetchResult>;

/** A deferred renderer import of a virtual entry, by its renderer module. */
export interface DeferredRenderer {
  name: string;
  url: string;
  importer: string;
}

/** The imports of one module, static imports and re-exports apart from dynamic. */
export interface ViteImports {
  deps: string[];
  dynamicDeps: string[];
  /** The files that Vite read into a stylesheet value, apart from its own file. */
  reads?: string[];
  renderers?: DeferredRenderer[];
}

/**
 * Runner bare imports must use the same resolved file as plugin imports. Vite
 * keeps that Node loads an import, also when it finds no file for Node now. It
 * then fails for another file that Node loads, and only a fresh worker takes it.
 * A plugin can still load that file, so the fetch goes first.
 */
async function fetchViteImport(
  { lookup, external }: Pick<ViteInputs, "lookup" | "external">,
  fetch: DevEnvironment["fetchModule"],
  ...args: Parameters<DevEnvironment["fetchModule"]>
) {
  const [source, importer, options] = args;
  if (!bareSpecifier(source)) return fetch(...args);
  const result = await lookup.resolve(source, importer);
  if (!result) return fetch(...args);
  const { resolved, importer: from } = result;
  try {
    return await fetch(resolved.id, from, options);
  } catch (error) {
    if (lookup.packageFiles.lost(source) && (await external(resolved.id, from)))
      lookup.packageFiles.refuse();
    throw error;
  }
}

/** The only server fetch boundary; a future router can select a server here. */
export function createViteFetch(
  server: ViteDevServer,
  input: ViteInputs,
  imports: Map<string, ViteImports>,
  version: string,
  reports: VitePluginReports,
  values: ViteStylesheetValues,
  retainedFiles: ReadonlyMap<string, Uint8Array> = new Map(),
  deferredRenderers: ReadonlyMap<string, string> = new Map(),
): ViteFetch {
  const environment = server.environments.ssr!;
  const virtualImporters = new ViteVirtualImporters();
  const retain = (file: string) => {
    if (input.files.has(file)) return;
    const bytes = retainedFiles.get(file);
    if (!bytes) throw new Error("Vite transform has no consumed source bytes");
    input.files.set(file, bytes);
  };
  return async (url, importer) => {
    try {
      const id = viteId(url);
      if (id.startsWith(input.runtimeKey))
        return { externalize: id, type: "module" };
      const library =
        (await resolveViteLibrary(input, id, importer)) ??
        (await resolveViteJsxSource(input, id, importer));
      const external = viteExternalFile(library ?? id);
      if (external) {
        const file = await input.paths.resolve(external);
        await recordViteInput(input, file);
        return {
          externalize: pathToFileURL(file).href,
          type: await externalType(file),
        };
      }
      let requested = viteUrl(library ?? url);
      const original = input.styles.original(id, importer);
      if (original) {
        const file = await input.paths.resolve(original.id);
        if (original.external && !input.paths.repositoryOwned(file)) {
          await recordViteInput(input, file);
          return {
            externalize: pathToFileURL(file).href,
            type: await externalType(file),
          };
        }
        requested = viteUrl(file);
      }
      const native =
        requested === viteUrl(url) && importer !== viteEntry
          ? await input.external(id, importer)
          : undefined;
      if (native) input.lookup.packageFiles.gave(requested, native);
      let result = native
        ? {
            externalize: pathToFileURL(native).href,
            type: await externalType(native),
          }
        : await fetchViteImport(
            input,
            environment.fetchModule.bind(environment),
            requested,
            importer,
            {
              cached: false,
            },
          );
      if ("cache" in result)
        throw new Error("uncached Vite fetch returned no code");
      if ("externalize" in result) {
        const file = viteFile(result.externalize);
        if (file) {
          const confined = await input.paths.resolve(file);
          if (input.paths.repositoryOwned(confined)) {
            result = await environment.fetchModule(
              viteUrl(confined),
              importer,
              { cached: false },
            );
            if ("cache" in result)
              throw new Error("uncached Vite fetch returned no code");
          } else {
            result.externalize = pathToFileURL(confined).href;
            await recordViteInput(input, confined);
          }
        }
      }
      virtualImporters.record(result, importer);
      if ("code" in result) {
        const physical = viteFile(result.id);
        const file = physical && (await input.paths.resolve(physical));
        if (file) retain(file);
        const graph = environment.moduleGraph;
        const { deps = [], dynamicDeps = [] } =
          graph.getModuleById(result.id)?.transformResult ?? {};
        const renderers =
          result.id === viteEntry
            ? await rendererUrls(
                graph,
                input.entryImports,
                deferredRenderers,
                dynamicDeps,
              )
            : [];
        const deferred = new Set(renderers.map(({ url }) => url));
        const reads = values.files(result.id);
        imports.set(result.id, {
          deps,
          reads,
          dynamicDeps: dynamicDeps.filter((url) => !deferred.has(url)),
          ...(renderers.length > 0 && {
            renderers: renderers.map((renderer) => ({
              ...renderer,
              importer: viteImporter(result),
            })),
          }),
        });
        for (const read of reads) retain(read);
        reports.nested.bundled.add(result.id);
        keepViteReports(reports, input, environment, result.id, reads);
        for (const lookups of reports.lookups(environment, result.id))
          keepViteLookups(input.paths, lookups);
        if (
          file &&
          physical &&
          result.id.startsWith(physical) &&
          file !== physical
        ) {
          const edges = imports.get(result.id)!;
          result.id = file + result.id.slice(physical.length);
          imports.set(result.id, edges);
        }
      }
      return result;
    } catch (error) {
      // Vite adds no id to a load error, so a module that it resolved gives its own.
      // An import that Vite did not resolve keeps its written specifier as id.
      const id = environment.moduleGraph.urlToModuleMap.get(viteId(url))?.id;
      if (id)
        await keepFailedReports(
          { pluginReports: reports },
          input,
          environment,
          id,
        );
      const file = id ? viteFile(id) : undefined;
      const resolved = file
        ? fs.existsSync(file)
        : viteUrl(url).startsWith("/@id/");
      throw viteFailure(
        error,
        input.paths,
        id && resolved ? id : (importer ?? url),
        version,
        (failed) =>
          virtualImporters.file(failed) ??
          file ??
          virtualImporters.file(importer),
      );
    }
  };
}

/**
 * The URL of each deferred renderer import of the virtual entry, in the order
 * of `deferred`, which maps the absolute path of each renderer to its module.
 */
async function rendererUrls(
  graph: EnvironmentModuleGraph,
  entryImports: ReadonlyMap<string, string>,
  deferred: ReadonlyMap<string, string>,
  urls: readonly string[],
): Promise<{ name: string; url: string }[]> {
  const renderers = [];
  for (const [file, name] of deferred) {
    const url = await rendererUrl(graph, entryImports.get(file), urls);
    if (url !== undefined) renderers.push({ name, url });
  }
  return renderers;
}

/** Use the file that the protected entry lookup selected before Vite rewrote the request URL. */
async function rendererUrl(
  graph: EnvironmentModuleGraph,
  id: string | undefined,
  urls: readonly string[],
): Promise<string | undefined> {
  if (id === undefined) return;
  const file = path.normalize(id);
  for (const url of urls) {
    const resolved = (await graph.getModuleByUrl(viteId(url)))?.id;
    if (resolved && path.normalize(resolved) === file) return url;
  }
}
