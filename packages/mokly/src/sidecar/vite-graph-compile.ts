import { createHash } from "node:crypto";
import path from "node:path";

import type { ViteImportResolution } from "../generated/sidecar/ViteImportResolution.js";
import type { ViteRendererState } from "../generated/sidecar/ViteRendererState.js";

import { rootModules } from "./bundle-entry.js";
import type { entryModule } from "./bundle-entry.js";
import type { ReadStates } from "./failed-lookups.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { namePreviews } from "./storybook-folders.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { prepareStorybookMocks } from "./storybook-vite-mocks.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import type { OpenViteGraph } from "./vite-contexts.js";
import { viteDeclaringExports } from "./vite-declaring-exports.js";
import { createViteFetch } from "./vite-fetch.js";
import type { ViteImports } from "./vite-fetch.js";
import { viteGraph, walkVite } from "./vite-graph.js";
import { verifyViteInputs } from "./vite-inputs.js";
import {
  invalidateViteImporters,
  snapshotViteInputs,
} from "./vite-invalidation.js";
import { viteMetadata } from "./vite-metadata.js";
import type { ViteInputs } from "./vite-plugin.js";
import { verifySetup } from "./vite-setup-snapshot.js";
import { excludeRebuildFiles } from "./vite-setup.js";
import { viteEntry, viteFile, viteModuleName, viteUrl } from "./vite-urls.js";

export async function compileViteGraph(
  { setup, input }: OpenViteGraph,
  entry: Awaited<ReturnType<typeof entryModule>>,
  version: string,
  storybookInputs: StorybookInputs | undefined,
) {
  const { paths } = input;
  for (const file of entry.previews.values()) paths.addConfigured(file);
  const imports = new Map<string, ViteImports>();
  const importers = input.lookup.configuredTargets.takeChanged(paths);
  invalidateViteImporters(setup.server, importers);
  for (const importer of importers) input.resolutions.delete(importer);
  const { recipe, children, mocks, renderers } = await withViteConfigResolution(
    input.lookup,
    async () => {
      await setup.stylesheetValues.refresh(setup.server.environments.ssr!);
      const mocks = await prepareStorybookMocks(
        setup.server.environments.ssr!,
        input,
        entry.previewProbe,
      );
      const fetch = createViteFetch(
        setup.server,
        input,
        imports,
        version,
        setup.pluginReports,
        setup.stylesheetValues,
        setup.snapshot?.files,
        entry.deferred,
      );
      return {
        ...(await walkVite(viteUrl(viteEntry), fetch, imports, version)),
        mocks,
      };
    },
  );
  for (const { result } of recipe.modules) {
    const file = "code" in result && viteFile(result.id);
    const source = file && mocks?.codeSources.get(file);
    if (!source || input.files.has(source)) continue;
    const bytes = setup.snapshot?.files.get(source);
    if (!bytes)
      throw new Error(
        `${paths.name(source)}: Vite transform has no consumed source bytes`,
      );
    input.files.set(source, bytes);
  }
  const { modules, physical, entryModules } = viteGraph(
    recipe,
    children,
    paths,
    input.files,
    input.entryImports,
    (id) => imports.get(id)?.reads ?? [],
    mocks?.codeSources,
  );
  await verifyViteInputs(input);
  const missing = missingPlaces(paths, renderers);
  for (const [file, state] of missing) input.states?.set(file, state);
  await verifySetup(setup, paths);
  const pluginSources = [...input.pluginInputs].flatMap(([file, digest]) =>
    digest === null ? [] : [paths.name(file)],
  );
  excludeRebuildFiles(setup, new Set([...physical.keys(), ...pluginSources]));
  const graphFiles = new Set(physical.values());
  const metadata = await viteMetadata(
    input,
    setup.state,
    graphFiles,
    storybookInputs,
    entry.previewProbe,
    missing,
  );
  const kept = setup.snapshot?.directories;
  setup.snapshot = snapshotViteInputs(input, metadata, setup.state);
  const mockModes = [...(mocks?.targets ?? [])]
    .filter(([file, mock]) => graphFiles.has(file) && !mock.redirect)
    .map(([file, { spy }]) => [paths.name(file), spy])
    .sort();
  const setupDigest =
    mockModes.length === 0
      ? setup.state.digest
      : createHash("sha256")
          .update(JSON.stringify([setup.state.digest, mockModes]))
          .digest("hex");
  return {
    recipe,
    renderers,
    modules,
    metadata: { ...metadata, kept },
    declaredExports: viteDeclaringExports(recipe, input),
    importResolutions: resolutions(input, graphFiles),
    setup: setup.state,
    setupDigest,
    pluginSources,
    previews: namePreviews(paths.sourceRoot, entry.previewProbe, entryModules),
    rootModules: rootModules(paths.sourceRoot, entry.inputPaths, entryModules),
    sources: Object.fromEntries(
      [...entry.inputPaths].map(([name, file]) => [
        name,
        Buffer.from(input.files.get(file) ?? []).toString("utf8"),
      ]),
    ),
    unmapped: paths.dependencyUsage.unmapped,
  };
}

export type GraphCompile = Awaited<ReturnType<typeof compileViteGraph>>;

/** Each place where a file can give a missing import of a failed renderer a target. */
function missingPlaces(
  paths: ModulePaths,
  renderers: Readonly<Record<string, ViteRendererState>>,
): ReadStates {
  const failed = Object.values(renderers).some(
    ({ status }) => status === "failed",
  );
  if (!failed) return new Map();
  return new Map(
    [...missingImports(paths).files].filter(([file]) => {
      try {
        return paths.name(file);
      } catch {
        // A file outside the roots of the request has no name, so nothing can watch it.
        return false;
      }
    }),
  );
}

function resolutions(
  input: ViteInputs,
  graphFiles: ReadonlySet<string>,
): ViteImportResolution[] {
  const resolutions: ViteImportResolution[] = [];
  for (const [id, imports] of input.resolutions) {
    const importer = viteFile(id);
    if (!importer || !graphFiles.has(importer)) continue;
    for (const [specifier, target] of imports) {
      const file = viteFile(target);
      if (!file || !graphFiles.has(file) || path.isAbsolute(specifier))
        continue;
      resolutions.push({
        importer: input.paths.name(importer),
        specifier,
        target: viteModuleName(input.paths, target),
        file: input.paths.name(file),
      });
    }
  }
  return resolutions.sort((a, b) =>
    a.specifier < b.specifier ? -1 : a.specifier > b.specifier ? 1 : 0,
  );
}
