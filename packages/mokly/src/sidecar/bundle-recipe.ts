import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import type { BuildResult } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { ResolutionPlan } from "../generated/sidecar/ResolutionPlan.js";
import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { importedAssetPaths } from "./asset-imports.js";
import { rootModules } from "./bundle-entry.js";
import { compiledGraph } from "./bundle-graph.js";
import { hasUnresolvedRequire } from "./bundle-runtime-requires.js";
import type { Bundled } from "./bundle.js";
import { capturedPlan } from "./captured-plan.js";
import { bundleResult, generationId, restore } from "./compiled.js";
import { metadataDigest } from "./file-digests.js";
import { bundleImportLinks } from "./import-links.js";
import type { Measurements } from "./measurements.js";
import type { ModulePaths } from "./module-paths.js";
import { recordBundlePackages } from "./nearer-packages.js";
import type { ConsumerRequire } from "./paths.js";
import type { BundleInputs } from "./plugins.js";
import { prepareRecipeEncoding } from "./recipe-encoding.js";
import type { ResolutionEvidence } from "./resolution-evidence.js";
import { resolutionInputs, skippedDigest } from "./resolution-inputs.js";
import type { ServeEditImports } from "./serve-edit-imports.js";
import { storybookFileLinks } from "./storybook-file-links.js";
import { namePreviews, recordPreviewInputs } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";
import {
  recordStorybookInputs,
  storybookInputsAgree,
} from "./storybook-inputs.js";
import { withLinkedFolders } from "./template-evidence.js";
import { contentInputs, toolchainIdentity } from "./toolchain.js";

/** One finished compile and the state that its plugins recorded. */
export interface CompiledBundle {
  /** The time before the first compile attempt. */
  started: bigint;
  params: BundleParams;
  paths: ModulePaths;
  require: ConsumerRequire;
  inputs: Pick<BundleInputs, "files" | "copies" | "cssModules" | "states">;
  compiled: Pick<BuildResult, "metafile" | "outputFiles" | "warnings">;
  inputPaths: Map<string, string>;
  previewProbe: PreviewProbe;
  runtimeKey: string;
  evidence: ResolutionEvidence | undefined;
  editImports: ServeEditImports | undefined;
  plan: ResolutionPlan | undefined;
}

/** The module graph, consumed digests, resolution inputs, and the recipe. */
export async function bundleRecipe(
  {
    started,
    params,
    paths,
    require,
    inputs,
    compiled,
    inputPaths,
    previewProbe,
    runtimeKey,
    evidence,
    editImports,
    plan,
  }: CompiledBundle,
  measurements: Measurements,
): Promise<Bundled> {
  const peers = require.snapshot();
  const folderEvidence = editImports
    ? measurements.runSync("sidecar.bundle.mapped-lookups", () => {
        const evidence = editImports.record(compiled.metafile!, paths);
        if (!evidence) return undefined;
        paths.workspaceLookups.runtimeFiles(Object.values(peers));
        if (hasUnresolvedRequire(compiled, peers, runtimeKey))
          paths.workspaceLookups.runtimeBuilds();
        return paths.workspaceLookups.marked(evidence);
      })
    : undefined;
  const files = await measurements.run("sidecar.bundle.graph", async () => {
    const files = await compiledGraph(compiled, paths, inputs.copies);
    return { ...files, ...bundleImportLinks(compiled.metafile!, paths, files) };
  });
  const { modules: graph, physical, entryModules, importLinks } = files;
  const previews = namePreviews(params.sourceRoot, previewProbe, entryModules);
  const roots = rootModules(params.sourceRoot, inputPaths, entryModules);
  // The compilation identity: module paths, imports and non-CSS source and
  // loader bytes, then the metadata inputs and the settings hashed below.
  // Without a full capture owner the evidence is never complete, so the
  // random runtime key keeps the identity fresh and the sources stay out.
  const sourced = evidence !== undefined;
  const hash = createHash("sha256");
  const physicalInputs: Record<string, string | null> = {};
  const metadataInputs: Record<string, string | null> = {};
  const storybook = require.storybook();
  importLinks.push(...storybookFileLinks(paths, previews, storybook?.peers));
  const importedAssets = importedAssetPaths(inputs.files);
  const readStates: Record<string, string> = {};
  measurements.runSync("sidecar.bundle.inputs", () => {
    for (const module of graph) {
      const absolute = physical.get(module.path)!;
      // Digest the bytes the compiler consumed, as the plugins recorded
      // them; a later read could see a newer file, so an unrecorded input
      // fails the bundle.
      const text = inputs.files.get(absolute);
      if (text === undefined)
        throw new Error(
          `Bundled source bytes were not recorded: ${module.path}`,
        );
      module.digest = createHash("sha256").update(text).digest("hex");
      const state = inputs.states?.get(absolute);
      if (state) readStates[module.path] = state;
      if (importedAssets.has(module.path)) module.importedAsset = true;
      // The digest names the bytes of a stylesheet too, which are no part of it.
      if (sourced)
        hash.update(JSON.stringify({ ...module, digest: undefined }));
      if (!module.path.endsWith(".css")) {
        if (sourced) hash.update(text);
        physicalInputs[absolute] = module.digest;
      }
    }
  });
  await recordPreviewInputs(
    params.sourceRoot,
    previewProbe,
    physicalInputs,
    metadataInputs,
  );
  const storybookInputsConsistent = storybookInputsAgree(storybook?.inputs);
  if (!storybookInputsConsistent && evidence)
    evidence.physical.complete = false;
  recordStorybookInputs(
    paths,
    storybook?.inputs,
    physicalInputs,
    metadataInputs,
    evidence?.physical,
  );
  for (const root of paths.dependencyRoots) {
    const file = path.join(root, "react/package.json");
    metadataInputs[paths.name(file)] = physicalInputs[file] =
      await skippedDigest(paths, file, physicalInputs);
  }
  let reactVersion: string | null = null;
  try {
    const file = require.resolve("react/package.json");
    const bytes = await fs.readFile(file);
    reactVersion = JSON.parse(bytes.toString()).version;
    metadataInputs[paths.name(file)] = physicalInputs[file] =
      await metadataDigest(file, physicalInputs, bytes);
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "MODULE_NOT_FOUND"
    ))
      throw error;
  }
  const directories = await measurements.run(
    "sidecar.bundle.resolution",
    async () => {
      await recordBundlePackages(compiled.metafile!, paths, started);
      return resolutionInputs(
        paths,
        physical.values(),
        physicalInputs,
        metadataInputs,
        editImports?.listed,
      );
    },
  );
  const coherent =
    folderEvidence &&
    editImports?.ordered(folderEvidence, directories.inputDirectories);
  evidence?.peers(peers);
  const reuseEvidence: ReuseEvidence = evidence
    ? await evidence.finish(compiled.metafile!)
    : (coherent ?? {
        complete: false,
        durable: false,
        inputs: {},
      });
  const toolchain = await toolchainIdentity();
  if (reuseEvidence.uncaptured === "serveEdit")
    Object.assign(reuseEvidence.inputs, previewProbe.links);
  if (!toolchain || !storybookInputsConsistent || paths.lookups.loops.size) {
    reuseEvidence.complete = false;
    delete reuseEvidence.uncaptured;
  }
  const reusable = reuseEvidence.complete;
  if (!reusable) hash.update(JSON.stringify(runtimeKey));
  hash.update(
    JSON.stringify([
      toolchain,
      [...(evidence?.physical.identityInputs ?? [])].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      ),
      Object.entries(peers).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ]),
  );
  hash.update(JSON.stringify(metadataInputs));
  hash.update(
    JSON.stringify([
      params.sourceRoot,
      paths.dependencyRoots,
      params.entryFiles,
      params.storiesFiles,
      Object.entries(previews),
      Object.entries(roots),
      storybook?.peers,
      params.parts,
      params.fileParts,
      params.configurationDirectory,
      params.repositoryRoots,
      params.moduleResolution,
      reactVersion,
    ]),
  );
  const compilation: CompiledGeneration = {
    toolchain: toolchain ?? "",
    ...(reuseEvidence.complete
      ? {
          ...(await contentInputs(evidence?.physical.identityInputs)),
          metadataIdentity: createHash("sha256")
            .update(
              JSON.stringify(
                [...(evidence?.physical.identityInputs ?? [])]
                  .map(([file, value]): [string, string | null] => [
                    path
                      .relative(paths.sourceRoot, file)
                      .split(path.sep)
                      .join("/"),
                    value,
                  ])
                  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
              ),
            )
            .digest("hex"),
        }
      : {}),
    reuseEvidence,
    identity: hash.digest("hex"),
    code: compiled.outputFiles![0]!.text,
    runtimeKey,
    dependencyRoots: paths.dependencyRoots,
    cssModules: [...inputs.cssModules],
    sources: Object.fromEntries(
      [...inputPaths].map(([file, physical]) => [
        file,
        Buffer.from(inputs.files.get(physical) ?? []).toString("utf8"),
      ]),
    ),
    peers,
    ...(storybook && { storybookReact: storybook.peers }),
    ...(Object.keys(previews).length && { storybookPreviews: previews }),
    ...(Object.keys(roots).length && { rootModules: roots }),
    unmappedDependencyDirectories: [
      ...new Set([
        ...paths.dependencyUsage.unmapped,
        ...(storybook?.dependencyDirectories ?? []),
      ]),
    ].sort(),
    ...directories,
    ...withLinkedFolders(files.templates, paths.lookups),
    ...(importLinks.length && { importLinks }),
    inputs: physicalInputs,
    metadataInputs,
  };
  const generation = restore(params, compilation, graph);
  const originalPathCount = plan?.paths.length ?? 0;
  const namedPlan = evidence
    ? evidence.candidates.attach(plan, reuseEvidence)
    : plan;
  let retainedPlan = capturedPlan(namedPlan, reuseEvidence);
  if (!retainedPlan && namedPlan?.candidates) {
    namedPlan.paths.length = originalPathCount;
    delete namedPlan.candidates;
    retainedPlan = capturedPlan(namedPlan, reuseEvidence);
  }
  const encoding = new Map<object, string>();
  const extras = { plan: retainedPlan, readStates, reused: false };
  const result = bundleResult(generation, extras, encoding);
  if (reusable && !compilation.reuseEvidence.complete) {
    delete compilation.metadataIdentity;
    delete compilation.contentInputs;
    compilation.identity = createHash("sha256")
      .update(compilation.identity + runtimeKey)
      .digest("hex");
    generation.id = generationId(compilation.identity, params.evaluation);
    result.generation = generation.id;
  } else prepareRecipeEncoding(result, encoding);
  return { generation, result };
}
