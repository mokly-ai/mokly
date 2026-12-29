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
import type { MainResults, MainSide } from "./load-storybook-main.js";
import { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
import {
  regularFile,
  storybookCandidates,
  storybookFolders,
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
export type StorybookMainCache = Map<string, Promise<MainResults["framework"]>>;

/** Read the selected main file with the package lookup of this source side. */
export async function readStorybook(
  params: ReadStorybookParams,
): Promise<ReadStorybookReply> {
  const paths = await ModulePaths.create(params);
  const directory = path.resolve(paths.sourceRoot, params.folder);
  const { selected, alternatives } = await findMain(
    paths.sourceRoot,
    params.folder,
  );
  const main = selected?.file;
  const missing = path.posix.join(params.folder, "main.*");
  const candidateError =
    selected?.error ?? alternatives.unreadable.values().next().value;
  const result: MainResults["stories"] =
    main &&
    selected?.error === undefined &&
    (candidateError === undefined || params.optional)
      ? await readProjectMain(params, paths, main, directory)
      : {
          inputs: new Map(),
          ...(!main && { storiesError: `${missing}: no main file found` }),
        };
  const reads = alternatives.inputs;
  const unreadable = new Set(alternatives.unreadable.keys());
  if (selected?.error !== undefined) unreadable.add(selected.file);
  if (result.unreadableMain !== undefined)
    unreadable.add(result.unreadableMain);
  mergeStorybookInputs(reads, result.inputs);
  let digestError: string | undefined;
  if (main && !reads.has(main) && !unreadable.has(main)) {
    const candidate = await readMainCandidate(main);
    if (candidate.kind === "unreadable") {
      unreadable.add(main);
      digestError = detail(candidate.error);
    } else
      observeStorybookInput(
        reads,
        main,
        candidate.kind === "readable" ? candidate.digest : null,
      );
  }
  const unreadableInputs = [...unreadable.keys()]
    .filter((file) => paths.repositoryOwned(file))
    .map((file) => logical(paths.sourceRoot, file));
  const files = {
    ...discoveryInputs(paths, reads),
    ...(unreadableInputs.length && { unreadableInputs }),
  };
  const failure =
    result.error ?? candidateError ?? digestError ?? result.storiesError;
  if (failure !== undefined && !params.optional)
    return { mainError: failure, reads: files };
  const loaded = result.main ?? main;
  return {
    main: loaded ? logical(paths.sourceRoot, loaded) : missing,
    entries: digestError === undefined ? (result.entries ?? []) : [],
    ...files,
    dependencyDirectories: dependencyDirectories(paths, result.inputs),
  };
}

async function readProjectMain(
  params: ReadStorybookParams,
  paths: ModulePaths,
  main: string,
  directory: string,
): Promise<MainResults["stories"]> {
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
    "stories",
  );
}

/**
 * Resolve the portable renderer through each folder's framework when needed.
 * `inputs` also gets the files of a lookup that fails. Of a load whose process still runs, it
 * gets only `main.*` then, because a later write of that process would start the lookup again
 * without end.
 */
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
  const unsettled: StorybookInputs = new Map();
  for (const folder of storybookFolders(params)) {
    const absolute = path.resolve(paths.sourceRoot, folder);
    const result = await frameworkMain(
      paths,
      folder,
      directory,
      lookup,
      cache,
      missing,
      side,
      inputs,
    );
    mergeStorybookInputs(result.running ? unsettled : inputs, result.inputs);
    if (result.running) {
      const [digest] = result.inputs.get(result.main) ?? [];
      observeStorybookInput(
        inputs,
        result.main,
        digest ?? (await fileDigest(result.main)),
      );
    }
    if (result.error !== undefined) throw new Error(result.error);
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
  mergeStorybookInputs(inputs, unsettled);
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
): Promise<MainResults["framework"] & { main: string }> {
  const absolute = path.resolve(paths.sourceRoot, folder);
  const { selected, alternatives } = await findMain(paths.sourceRoot, folder);
  mergeStorybookInputs(inputs, alternatives.inputs);
  const candidateError =
    selected?.error ?? alternatives.unreadable.values().next().value;
  if (candidateError !== undefined) throw new Error(candidateError);
  if (!selected) throw missing;
  const main = selected.file;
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
      "framework",
    );
    cache.set(main, loaded);
  }
  return { main, ...(await loaded) };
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

async function findMain(root: string, folder: string) {
  let selected: { file: string; error?: string } | undefined;
  const inputs: StorybookInputs = new Map();
  const unreadable = new Map<string, string>();
  for (const name of storybookCandidates(folder, "main")) {
    const file = path.resolve(root, name);
    const candidate = await readMainCandidate(file);
    if (candidate.kind !== "absent" && selected === undefined) {
      selected =
        candidate.kind === "unreadable"
          ? { file, error: detail(candidate.error) }
          : { file };
    } else if (candidate.kind === "unreadable") {
      unreadable.set(file, detail(candidate.error));
    } else
      observeStorybookInput(
        inputs,
        file,
        candidate.kind === "readable" ? candidate.digest : null,
      );
  }
  return { selected, alternatives: { inputs, unreadable } };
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
