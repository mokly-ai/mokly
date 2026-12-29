import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundlePart } from "../generated/sidecar/BundlePart.js";
import type { TransformViteCssParams } from "../generated/sidecar/TransformViteCssParams.js";

import { filedParts, partOfFile } from "./part-renderers.js";
import { logical } from "./path-scope.js";

/**
 * The Vite setup of one graph, with repository-relative paths: Storybook's
 * merged setup of a Storybook folder, or the app setup of a base folder.
 */
export interface ViteGraphSetup {
  /**
   * The name of the graph, which `ViteFolderGraph.folder` carries: the
   * Storybook folder, or `./` and the base folder of an app setup.
   */
  key: string;
  /** The Storybook folder of a Storybook setup. */
  storybook?: string;
  /** The setup folder: the parent of the Storybook folder, or the base folder. */
  folder: string;
}

type PartSettings = Pick<BundleParams, "parts" | "sourceRoot">;

/**
 * The name prefix of an app setup graph. A normalized repository-relative
 * path, such as the name of a Storybook folder, never starts with it.
 */
const appPrefix = "./";

/** The parts of a request. A request without parts has one part in the source root. */
function requestParts({ parts }: Pick<BundleParams, "parts">): BundlePart[] {
  return parts?.length ? parts : [{}];
}

/** The repository-relative form of a path that the request names. */
function repositoryPath({ sourceRoot }: PartSettings, name: string): string {
  return logical(sourceRoot, path.resolve(sourceRoot, name));
}

function parentFolder(folder: string): string {
  const slash = folder.lastIndexOf("/");
  return slash === -1 ? "" : folder.slice(0, slash);
}

/** The Storybook folder that each part names, once each, in configuration order. */
export function partStorybookFolders(params: PartSettings): string[] {
  return [
    ...new Set(
      requestParts(params).flatMap(({ storybook }) =>
        storybook === undefined ? [] : [repositoryPath(params, storybook)],
      ),
    ),
  ];
}

/**
 * The setup of each part, in configuration order: the merged setup of its
 * Storybook folder when `folders`, the existing folders, holds it, or else the
 * app setup of its base folder.
 */
export function partSetups(
  params: PartSettings,
  folders: ReadonlySet<string>,
): ViteGraphSetup[] {
  return requestParts(params).map(({ storybook, dir }) => {
    const folder =
      storybook === undefined ? undefined : repositoryPath(params, storybook);
    return folder !== undefined && folders.has(folder)
      ? { key: folder, storybook: folder, folder: parentFolder(folder) }
      : appSetup(repositoryPath(params, dir ?? ""));
  });
}

/**
 * Each setup once, in the configuration order of the first part that uses it,
 * because a map keeps the order in which it first got each key.
 */
export function graphSetups(
  setups: readonly ViteGraphSetup[],
): ViteGraphSetup[] {
  return [...new Map(setups.map((setup) => [setup.key, setup])).values()];
}

/**
 * The setup of an entry module or a stories file: the setup of its part, which
 * `partOfFile` gives.
 */
export function fileSetup(
  params: Pick<BundleParams, "fileParts">,
  setups: readonly ViteGraphSetup[],
  file: string,
): ViteGraphSetup {
  return setups[partOfFile(params, file)] ?? setups[0]!;
}

/**
 * The setup of a stylesheet from `setups`, the setup of each part: the setup
 * of the graph that imports it, or the setup of its owner part when no graph
 * imports it. A request that names neither, which the core sends for the one
 * graph of a single setup, takes the setup of the first part, as a part that
 * the request does not have does.
 */
export function stylesheetSetup(
  { owner }: Pick<TransformViteCssParams, "owner">,
  setups: readonly ViteGraphSetup[],
): ViteGraphSetup {
  if (owner?.kind === "graph") return namedSetup(owner.name);
  return setups[owner?.index ?? 0] ?? setups[0]!;
}

/**
 * The graph whose setup selects the one React runtime of every graph: the
 * setup of the first part, in configuration order, whose entry modules or
 * stories files compile, or the first setup when no part has such a file.
 */
export function reactSetup(
  params: Pick<BundleParams, "fileParts" | "entryFiles" | "storiesFiles">,
  setups: readonly ViteGraphSetup[],
): string {
  const parts = filedParts(params);
  return (setups.find((_, part) => parts.has(part)) ?? setups[0]!).key;
}

/** The setup of a graph from its name. */
export function namedSetup(key: string): ViteGraphSetup {
  const base = appSetupFolder(key);
  return base === undefined
    ? { key, storybook: key, folder: parentFolder(key) }
    : appSetup(base);
}

/** The base folder of an app setup graph name, or undefined for a Storybook folder. */
function appSetupFolder(key: string): string | undefined {
  return key.startsWith(appPrefix) ? key.slice(appPrefix.length) : undefined;
}

/**
 * The name of a graph in a split clause: `the Vite setup of` and the base
 * folder of an app setup, or `folder` and the Storybook folder.
 */
export function graphName(graph: string, folder: string): string {
  const base = appSetupFolder(graph);
  return base === undefined
    ? `${folder}${JSON.stringify(graph)}`
    : `the Vite setup of ${JSON.stringify(base)}`;
}

function appSetup(base: string): ViteGraphSetup {
  return { key: appPrefix + base, folder: base };
}
