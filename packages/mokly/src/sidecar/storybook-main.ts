import { createRequire, findPackageJSON } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { ReadStorybookParams } from "../generated/sidecar/ReadStorybookParams.js";
import type { ReadStorybookReply } from "../generated/sidecar/ReadStorybookReply.js";

import { detail } from "./errors.js";
import { fileDigest } from "./file-digests.js";
import { dependencyDirectory } from "./importer-resolution.js";
import { loadMain } from "./load-storybook-main.js";
import type { MainResult, MainSide } from "./load-storybook-main.js";
import { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
import {
  regularFile,
  storybookCandidates,
  storybookFolders,
  storybookMain,
} from "./storybook-folders.js";
import {
  discoveryInputs,
  mergeStorybookInputs,
  observeStorybookInput,
} from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { readMainCandidate } from "./storybook-main-candidate.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { ViteLookup } from "./vite-resolution.js";

type Lookup = (name: string, directory: string) => Promise<string | Error>;
export type StorybookMainCache = Map<string, Promise<MainResult>>;

/** Read the selected main file with the package lookup of this source side. */
export async function readStorybook(
  params: ReadStorybookParams,
): Promise<ReadStorybookReply> {
  const paths = await ModulePaths.create(params);
  const directory = path.resolve(paths.sourceRoot, params.folder);
  const reads: StorybookInputs = new Map();
  const { main, unreadable } = await findMain(
    paths.sourceRoot,
    params.folder,
    reads,
  );
  const name = main
    ? logical(paths.sourceRoot, main)
    : path.posix.join(params.folder, "main.*");
  if (unreadable.size && !params.optional)
    return { mainError: detail(unreadable.values().next().value) };
  const result: MainResult =
    main && !unreadable.has(main)
      ? await readProjectMain(params, paths, main, directory)
      : {
          inputs: new Map(),
          ...(!main && { storiesError: `${name}: no main file found` }),
        };
  mergeStorybookInputs(reads, result.inputs);
  if (result.unreadableMain !== undefined)
    unreadable.set(result.unreadableMain, result.error);
  if (main && !reads.has(main) && !unreadable.has(main)) {
    const candidate = await readMainCandidate(main);
    if (candidate.kind === "unreadable") unreadable.set(main, candidate.error);
    else
      observeStorybookInput(
        reads,
        main,
        candidate.kind === "readable" ? candidate.digest : null,
      );
  }
  const loaderError =
    result.error ??
    (unreadable.size ? detail(unreadable.values().next().value) : undefined);
  const failure = loaderError ?? result.storiesError;
  if (failure !== undefined && !params.optional) return { mainError: failure };
  const unreadableInputs = [...unreadable.keys()]
    .filter((file) => paths.repositoryOwned(file))
    .map((file) => logical(paths.sourceRoot, file));
  return {
    main: name,
    entries: unreadable.size ? [] : (result.entries ?? []),
    ...(result.framework !== undefined && { framework: result.framework }),
    ...(loaderError !== undefined && { loaderError }),
    observedInputs: Object.fromEntries(
      [...reads].map(([file, versions]) => [file, [...versions]]),
    ),
    ...discoveryInputs(paths, reads),
    ...(unreadableInputs.length && { unreadableInputs }),
    dependencyDirectories: dependencyDirectories(paths, result.inputs),
  };
}

async function readProjectMain(
  params: ReadStorybookParams,
  paths: ModulePaths,
  main: string,
  directory: string,
): Promise<MainResult> {
  const config = path.resolve(paths.sourceRoot, params.configurationDirectory);
  const lookup = new ViteLookup(paths, config);
  const resolve = (from: string) =>
    fileURLToPath(
      lookup.sync(
        "storybook/package.json",
        path.join(from, "package.json"),
        (specifier, parent) =>
          pathToFileURL(createRequire(parent).resolve(specifier)).href,
      ),
    );
  let manifest: string;
  try {
    try {
      manifest = resolve(config);
    } catch (error) {
      if (!viteMissingImport(error)) throw error;
      manifest = resolve(path.dirname(directory));
    }
  } catch (error) {
    return {
      storiesError: `${logical(paths.sourceRoot, main)}: ${detail(error)}`,
      inputs: new Map(),
    };
  }
  return loadMain(
    main,
    directory,
    manifest,
    { ...params, sourceRoot: paths.sourceRoot },
    true,
  );
}

/** Resolve the portable renderer through each folder's framework when needed. */
export async function storybookFrameworks(
  params: BundleParams,
  paths: ModulePaths,
  directory: string,
  lookup: Lookup,
  cache: StorybookMainCache,
  missing: Error,
  side: MainSide,
  inputs: StorybookInputs,
) {
  const peers = new Map<string, string>();
  const directories = new Set<string>();
  for (const folder of storybookFolders(params)) {
    const absolute = path.resolve(paths.sourceRoot, folder);
    const preloaded = storybookMain(params, folder);
    const result: MainResult = preloaded
      ? {
          ...(preloaded.framework !== undefined && {
            framework: preloaded.framework,
          }),
          ...(preloaded.loaderError !== undefined && {
            error: preloaded.loaderError,
          }),
          inputs: new Map(
            Object.entries(preloaded.observedInputs).map(([file, versions]) => [
              file,
              new Set(versions),
            ]),
          ),
        }
      : await frameworkMain(
          paths,
          folder,
          directory,
          lookup,
          cache,
          missing,
          side,
          inputs,
        );
    if (result.error !== undefined) throw new Error(result.error);
    mergeStorybookInputs(inputs, result.inputs);
    for (const dependency of dependencyDirectories(paths, result.inputs))
      directories.add(dependency);
    if (!result.framework) throw missing;
    const specifierOrManifest =
      path.isAbsolute(result.framework) &&
      !(await regularFile(result.framework))
        ? path.join(result.framework, "package.json")
        : result.framework;
    const framework = await lookup(specifierOrManifest, absolute);
    if (framework instanceof Error) throw missing;
    const react = await resolveReact(paths, framework);
    if (!react) throw missing;
    for (const file of [framework, react]) {
      observeStorybookInput(inputs, file, await fileDigest(file));
      const manifest = findPackageJSON(pathToFileURL(file).href);
      if (manifest)
        observeStorybookInput(inputs, manifest, await fileDigest(manifest));
    }
    peers.set(folder, react);
  }
  return {
    inputs,
    peers: Object.fromEntries(peers),
    dependencyDirectories: [...directories].sort(),
  };
}

async function frameworkMain(
  paths: ModulePaths,
  folder: string,
  directory: string,
  lookup: Lookup,
  cache: StorybookMainCache,
  missing: Error,
  side: MainSide,
  inputs: StorybookInputs,
): Promise<MainResult> {
  const absolute = path.resolve(paths.sourceRoot, folder);
  const { main, unreadable } = await findMain(paths.sourceRoot, folder, inputs);
  if (unreadable.size)
    throw new Error(detail(unreadable.values().next().value));
  if (!main) throw missing;
  let loaded = cache.get(main);
  if (!loaded) {
    const specifier = "storybook/package.json";
    let manifest = await lookup(specifier, directory);
    if (manifest instanceof Error)
      manifest = await lookup(specifier, path.dirname(absolute));
    if (manifest instanceof Error) throw missing;
    loaded = loadMain(
      main,
      absolute,
      manifest,
      { ...side, sourceRoot: paths.sourceRoot },
      false,
    );
    cache.set(main, loaded);
  }
  return loaded;
}

function dependencyDirectories(paths: ModulePaths, inputs: StorybookInputs) {
  const root = paths.dependencyRoot ?? paths.sourceRoot;
  const directories = new Set<string>();
  for (const [file, versions] of inputs) {
    if (versions.size === 1 && versions.has(null)) continue;
    const directory = dependencyDirectory(root, file);
    if (directory) directories.add(logical(root, directory));
  }
  return [...directories].sort();
}

async function findMain(root: string, folder: string, inputs: StorybookInputs) {
  let main: string | undefined;
  const unreadable = new Map<string, unknown>();
  for (const name of storybookCandidates(folder, "main")) {
    const file = path.resolve(root, name);
    const candidate = await readMainCandidate(file);
    if (candidate.kind === "unreadable") unreadable.set(file, candidate.error);
    if (candidate.kind !== "absent" && main === undefined) main = file;
    else if (candidate.kind !== "unreadable")
      observeStorybookInput(
        inputs,
        file,
        candidate.kind === "readable" ? candidate.digest : null,
      );
  }
  return { main, unreadable };
}

async function resolveReact(
  paths: ModulePaths,
  framework: string,
): Promise<string | undefined> {
  try {
    const react = createRequire(framework).resolve("@storybook/react");
    return await paths.resolve(react, "@storybook/react");
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
  }
}
