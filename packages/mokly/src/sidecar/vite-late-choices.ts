import fs from "node:fs";
import type { ResolveHookContext } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { linkedPaths } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { ancestorNodeModules } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { packageName } from "./specifier.js";
import {
  folderImport,
  pathImport,
  probeNodeImport,
} from "./vite-import-probes.js";
import { nodeFile, required } from "./vite-node-files.js";
import { firstReads, installed } from "./vite-node-loads.js";
import { SetupRecord } from "./vite-setup-record.js";

export interface Lookup {
  specifier: string;
  context: ResolveHookContext;
}

/**
 * The path or the `#` name that a request names. Nothing for a package and for a bad address.
 */
export function requestedPath({
  specifier,
  context,
}: Lookup): string | undefined {
  const named = pathImport(specifier);
  if (specifier.startsWith("#")) return specifier;
  if (required(context.conditions)) return named ? specifier : undefined;
  if (!named && !specifier.startsWith("file:")) return;
  try {
    const file = fileURLToPath(new URL(specifier, context.parentURL));
    return named && !path.isAbsolute(specifier) ? specifier : file;
  } catch {
    return undefined;
  }
}

/** The files that decided a lookup. */
export interface Choices {
  files: string[];
  /** Whether the lookup gives another result now, so Node used earlier bytes of a manifest. */
  outdated: boolean;
  /** Whether a `#` name leads to a package, whose manifest then decided too. */
  packaged?: boolean;
}

/**
 * The files that made Node take `file` for a path or a `#` name: the manifest that names it, and
 * each path to them through a link.
 */
export function choiceFiles(
  paths: ModulePaths,
  lookup: Lookup,
  file: string,
): Choices {
  const none = { files: [], outdated: false };
  const requested = requestedPath(lookup);
  if (requested === undefined || installed(file)) return none;
  const [source] = firstReads(file);
  if (!source) return none;
  const record = new SetupRecord(paths);
  try {
    const parent = nodeFile(lookup.context.parentURL);
    // An installed module names its own files, except by an absolute path.
    if (!path.isAbsolute(requested) && parent && installed(parent)) return none;
    if (source.real === file && names(parent, requested, file)) return none;
    const named = probe(record, paths, requested, lookup.context);
    const manifests = [
      ...settings(record, true),
      ...(named && parent ? packageManifest(named, parent) : []),
    ];
    const selecting = [...record.probes].flatMap(([name, found]) =>
      found?.real === source.real ? [name] : [],
    );
    const linked = [...manifests, ...selecting].flatMap((name) =>
      [...linkedPaths(paths.sourceRoot, name)].map(({ file }) => file),
    );
    return {
      files: [...new Set([...manifests, ...linked])],
      outdated: !selecting.length,
      packaged: !!named,
    };
  } catch {
    // A place that Mokly cannot read is no input.
    return none;
  }
}

/** The manifests that lookups without a result read, and the places where they found no file. */
export function failedPlaces(
  paths: ModulePaths,
  failed: readonly Lookup[],
): { manifests: Choices; absent: string[] } {
  const record = new SetupRecord(paths);
  for (const lookup of failed)
    try {
      const requested = requestedPath(lookup);
      if (requested !== undefined)
        probe(record, paths, requested, lookup.context);
    } catch {
      // The plugin handled the lookup, and a place that Mokly cannot read is no input.
    }
  const probes = [...record.probes];
  return {
    manifests: {
      files: settings(record, true),
      outdated: probes.some(([, found]) => found?.kind === "file"),
    },
    absent: [
      ...settings(record, false),
      ...probes.flatMap(([file, found]) => (found ? [] : [file])),
    ],
  };
}

function probe(
  record: SetupRecord,
  paths: ModulePaths,
  requested: string,
  { parentURL, conditions }: ResolveHookContext,
): string | undefined {
  const name = path.isAbsolute(requested)
    ? sidePath(paths, requested)
    : requested;
  return probeNodeImport(
    record,
    paths,
    name,
    parentURL,
    new Set(conditions),
    false,
  );
}

/** The manifest of the package that Node finds for `parent`, also when its file has a nearer one. */
function packageManifest(name: string, parent: string): string[] {
  for (const modules of ancestorNodeModules(path.dirname(parent))) {
    const file = path.join(modules, packageName(name), "package.json");
    if (fs.existsSync(file)) return [fs.realpathSync.native(file)];
  }
  return [];
}

/** The path of this side for one in another root of the repository. Node gives its file too. */
function sidePath(
  { sourceRoot, repositoryRoots }: ModulePaths,
  file: string,
): string {
  if (inside(sourceRoot, file)) return file;
  const root = repositoryRoots.find((root) => inside(root, file));
  // The end slash of a folder is a part of the request.
  return root === undefined
    ? file
    : path.join(sourceRoot, logical(root, file)) +
        (file.endsWith("/") ? "/" : "");
}

/** The manifests that a lookup tried for the file of a folder or of a `#` name. */
function settings({ settings }: SetupRecord, present: boolean): string[] {
  return [...settings].flatMap(([file, digest]) =>
    (digest !== null) === present ? [file] : [],
  );
}

/** Whether a path names a file itself, with or without the extension that `require` adds. */
function names(
  parent: string | undefined,
  requested: string,
  file: string,
): boolean {
  if (requested.startsWith("#") || folderImport(requested)) return false;
  const [plain] = requested.split(/[?#]/);
  return [requested, plain!].some((name) =>
    ["", ".js", ".json", ".node"].some(
      (end) => path.resolve(parent ?? file, "..", name) + end === file,
    ),
  );
}
