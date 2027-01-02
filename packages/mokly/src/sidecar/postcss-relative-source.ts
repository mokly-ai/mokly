import path from "node:path";
import { pathToFileURL } from "node:url";

import { resolutionExtensions, rewrittenFiles } from "./mapped-selection.js";
import type { ModulePaths } from "./module-paths.js";
import { parsePackageJson } from "./package-json.js";
import { inside } from "./path-scope.js";
import { recordModulePath } from "./postcss-evidence.js";
import { scriptExtension } from "./workspace-sources.js";

export interface RelativeSource {
  /** The path that the request reaches, before links. */
  named: string;
  file: string;
}

const absences = new Set<string>();

/** The candidates of path requests that gave no file in this process. */
export function absentCandidates(): string[] {
  return [...absences];
}

/** Whether Node resolves the name as a path that can stand for a script. */
export function scriptRequest(name: string): boolean {
  return (
    (path.isAbsolute(name) || relativeName(name)) &&
    !/\.(?:json|node)$/.test(name)
  );
}

/** Whether Node resolves the name from the folder of the importer. */
export function relativeName(name: string): boolean {
  return /^\.\.?(?:\/|$)/.test(portable(name));
}

function portable(name: string): string {
  return path.sep === "\\" ? name.replaceAll("\\", "/") : name;
}

/**
 * Find a script source after Node misses a request in every folder. As in the
 * PostCSS compiler, a file comes first, then the `main` target of a folder, then
 * its index file. Every candidate that can win before the source is recorded,
 * also those of Node.
 */
export function relativeSource(
  paths: ModulePaths,
  name: string,
  folders: readonly string[],
  nodeExtensions: readonly string[],
): RelativeSource | undefined {
  const extensions = resolutionExtensions(
    paths.settings.resolveExtensions,
  ).filter((extension) => scriptExtension.test(extension));
  const folderOnly = /(?:^|\/)\.{0,2}$/.test(portable(name));
  const candidates: string[] = [];
  for (const base of new Set(
    folders.map((folder) => path.resolve(folder, name)),
  )) {
    if (!inside(paths.sourceRoot, base)) continue;
    const main = mainTarget(paths, base);
    if (!folderOnly) {
      recordNodeFile(base, nodeExtensions);
      candidates.push(...fileCandidates(base, extensions));
    }
    for (const folder of main === undefined ? [base] : [main, base]) {
      if (folder === main) {
        recordNodeFile(main, nodeExtensions);
        candidates.push(...fileCandidates(main, extensions));
      }
      recordNodeIndex(folder, nodeExtensions);
      candidates.push(...indexCandidates(folder, extensions));
    }
  }
  for (const named of candidates) {
    if (!paths.workspaceLookups.confined(path.dirname(named))) continue;
    const file = paths.workspaceLookups.candidate(named);
    if (file !== undefined) return { named, file: paths.observe(file) };
    absences.add(named);
  }
}

function mainTarget(paths: ModulePaths, folder: string): string | undefined {
  if (!paths.workspaceLookups.confined(folder)) return;
  const manifest = path.join(folder, "package.json");
  const contents = paths.workspaceLookups.manifest(manifest, false);
  if (contents === undefined) absences.add(manifest);
  else recordModulePath(pathToFileURL(manifest).href);
  if (!contents) return;
  const main = parsePackageJson(contents, [], true).values("main").at(-1);
  if (typeof main === "string" && main) return path.resolve(folder, main);
}

/** A `.js`, `.mjs`, or `.cjs` name also tries each extension of a source. */
function fileCandidates(base: string, extensions: readonly string[]): string[] {
  const suffix = /\.[cm]?js$/;
  const sources = suffix.test(base)
    ? extensions.filter((extension) => !suffix.test(extension))
    : [];
  return [
    ...extensions.map((extension) => base + extension),
    ...rewrittenFiles(base),
    ...sources.map((extension) => base.replace(suffix, extension)),
  ];
}

function indexCandidates(
  folder: string,
  extensions: readonly string[],
): string[] {
  return extensions.map((extension) => path.join(folder, "index" + extension));
}

function recordNodeFile(base: string, extensions: readonly string[]): void {
  absences.add(base);
  for (const extension of extensions) absences.add(base + extension);
}

function recordNodeIndex(folder: string, extensions: readonly string[]): void {
  for (const extension of extensions)
    absences.add(path.join(folder, "index" + extension));
}
