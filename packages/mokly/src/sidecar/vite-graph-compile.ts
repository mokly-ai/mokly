import { createHash } from "node:crypto";
import path from "node:path";

import type { ViteFolderGraph } from "../generated/sidecar/ViteFolderGraph.js";

import type { entryModule } from "./bundle-entry.js";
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
import { viteEntry, viteUrl } from "./vite-urls.js";

export async function compileViteGraph(
  { setup, input, directory }: OpenViteGraph,
  entry: Awaited<ReturnType<typeof entryModule>>,
  version: string,
  storybookInputs: StorybookInputs | undefined,
) {
  const { paths } = input;
  for (const file of entry.previews.values()) paths.addConfigured(file);
  const { recipe, children, mocks } = await withViteConfigResolution(
    input.lookup,
    async () => {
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
      return {
        ...(await walkVite(viteUrl(viteEntry), fetch, imports, version)),
        mocks,
      };
    },
  );
  const { modules, physical, entryModules } = viteGraph(
    recipe,
    children,
    paths,
    input.files,
    input.entryImports,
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
  const mockModes = [...(mocks ?? [])]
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
    modules,
    metadata,
    declaredExports: viteDeclaringExports(recipe, input),
    resolvedImports: resolutions(input, graphFiles),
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
): ViteFolderGraph["resolvedImports"] {
  const byFile = new Map<string, Set<string>>();
  for (const [importer, imports] of input.resolutions) {
    if (!graphFiles.has(importer)) continue;
    for (const [source, file] of imports) {
      if (!graphFiles.has(file) || path.isAbsolute(source)) continue;
      const name = input.paths.name(file);
      let specifiers = byFile.get(name);
      if (!specifiers) byFile.set(name, (specifiers = new Set()));
      specifiers.add(source);
    }
  }
  return Object.fromEntries(
    [...byFile].map(([file, specifiers]) => [file, [...specifiers].sort()]),
  );
}
