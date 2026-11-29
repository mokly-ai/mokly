import { createHash } from "node:crypto";
import path from "node:path";

import type { ViteImportResolution } from "../generated/sidecar/ViteImportResolution.js";

import type { entryModule } from "./bundle-entry.js";
import { SidecarError } from "./errors.js";
import { namePreviews } from "./storybook-folders.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { prepareStorybookMocks } from "./storybook-vite-mocks.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import type { OpenViteGraph } from "./vite-contexts.js";
import { viteDeclaringExports } from "./vite-declaring-exports.js";
import { createViteFetch } from "./vite-fetch.js";
import { viteGraph, walkVite } from "./vite-graph.js";
import { verifyViteInputs } from "./vite-inputs.js";
import { snapshotViteInputs } from "./vite-invalidation.js";
import { viteMetadata } from "./vite-metadata.js";
import type { ViteInputs } from "./vite-plugin.js";
import { verifySetup } from "./vite-setup-snapshot.js";
import { excludeRebuildFiles } from "./vite-setup.js";
import { viteEntry, viteFile, viteModuleName, viteUrl } from "./vite-urls.js";

export async function compileViteGraph(
  { setup, input, directory }: OpenViteGraph,
  entry: Awaited<ReturnType<typeof entryModule>>,
  version: string,
  storybookInputs: StorybookInputs | undefined,
) {
  const { paths } = input;
  for (const file of entry.previews.values()) paths.addConfigured(file);
  const { recipe, children, mocks, rendererCapture, rendererChildren } =
    await withViteConfigResolution(input.lookup, async () => {
      const mocks = await prepareStorybookMocks(
        setup.server.environments.ssr!,
        input,
        entry.previewProbe,
      );
      const imports = new Map<string, string[]>();
      const fetch = createViteFetch(
        setup.server,
        input,
        imports,
        version,
        setup.pluginReports,
        setup.snapshot?.files,
      );
      const graph = {
        ...(await walkVite(viteUrl(viteEntry), fetch, imports, version)),
        mocks,
        rendererCapture: undefined,
        rendererChildren: undefined,
      };
      if (!entry.renderer) return graph;
      try {
        const renderer = await walkVite(
          viteUrl(entry.renderer),
          fetch,
          imports,
          version,
        );
        return {
          ...graph,
          rendererChildren: renderer.children,
          rendererCapture: {
            status: "ready" as const,
            entry: renderer.recipe.entry,
            fetches: renderer.recipe.modules,
            declaredExports: viteDeclaringExports(renderer.recipe, input),
          },
        };
      } catch (error) {
        if (!(error instanceof SidecarError) || error.code !== "bundle-failed")
          throw error;
        return {
          ...graph,
          rendererCapture: {
            status: "failed" as const,
            message: error.message,
          },
        };
      }
    });
  const allModules =
    rendererCapture?.status === "ready"
      ? [...recipe.modules, ...rendererCapture.fetches]
      : recipe.modules;
  for (const { result } of allModules) {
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
    { modules: allModules },
    rendererChildren ? new Map([...children, ...rendererChildren]) : children,
    paths,
    input.files,
    input.entryImports,
    mocks?.codeSources,
  );
  await verifyViteInputs(input);
  await verifySetup(setup, directory, paths);
  excludeRebuildFiles(setup, new Set(physical.keys()));
  const graphFiles = new Set(physical.values());
  const metadata = await viteMetadata(
    input,
    setup.state,
    graphFiles,
    storybookInputs,
    entry.previewProbe,
  );
  setup.snapshot = await snapshotViteInputs(input, metadata, setup.state);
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
    rendererCapture,
    modules,
    metadata,
    declaredExports: viteDeclaringExports(recipe, input),
    importResolutions: resolutions(input, graphFiles),
    setup: setup.state,
    setupDigest,
    previews: namePreviews(paths.sourceRoot, entry.previewProbe, entryModules),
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
