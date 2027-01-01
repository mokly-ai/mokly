import { createHash } from "node:crypto";
import path from "node:path";

import type { ViteImportResolution } from "../generated/sidecar/ViteImportResolution.js";

import { rootModules } from "./bundle-entry.js";
import type { entryModule } from "./bundle-entry.js";
import { namePreviews, storybookCandidates } from "./storybook-folders.js";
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
import { missingPlaces } from "./vite-missing-places.js";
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
  );
  const { packageFiles } = input.lookup;
  const { passed } = paths.lookups;
  const last = setup.snapshot?.metadata;
  if (packageFiles.arrived(passed, last, metadata.inputs))
    packageFiles.refuse();
  const kept = setup.snapshot?.directories;
  const places = missingPlaces(paths, renderers, setup.snapshot?.missingPlaces);
  setup.snapshot = snapshotViteInputs(input, metadata, setup.state, places);
  const mockModes = [...(mocks?.targets ?? [])]
    .filter(([file, mock]) => graphFiles.has(file) && !mock.redirect)
    .map(([file, { spy }]) => [paths.name(file), spy])
    .sort();
  const setupDigest = createHash("sha256")
    .update(
      JSON.stringify([
        setup.state.digest,
        input.install.digest(),
        mockModes,
        ...reportedSetupFiles(input),
      ]),
    )
    .digest("hex");
  return {
    recipe,
    renderers,
    missingPlaces: places,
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

const setupFiles = new Set([
  "package.json",
  "tsconfig.json",
  ...storybookCandidates("", "preview"),
]);

/**
 * The files that a plugin reports and that can also be setup files of a module or a story. The
 * core can give such a file only to the documents that use the module or the preview, but a report
 * is an input of each document.
 */
function reportedSetupFiles({ paths, pluginInputs }: ViteInputs) {
  return [...pluginInputs]
    .filter(
      ([file, digest]) =>
        digest !== null && setupFiles.has(path.basename(file)),
    )
    .map(([file, digest]) => [paths.name(file), digest])
    .sort();
}

function resolutions(
  input: ViteInputs,
  graphFiles: ReadonlySet<string>,
): ViteImportResolution[] {
  const resolutions: ViteImportResolution[] = [];
  for (const [id, imports] of input.resolutions) {
    const importer = viteFile(id);
    if (!importer || !graphFiles.has(importer)) continue;
    for (const [specifier, { target }] of imports) {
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
