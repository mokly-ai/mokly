import path from "node:path";

import { resolutionExtensions, rewrittenFiles } from "./mapped-selection.js";
import type { ModulePaths } from "./module-paths.js";
import { parsePackageJson } from "./package-json.js";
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

/** Whether Node resolves the name as a path, not as a package. */
export function pathRequest(name: string): boolean {
  return path.isAbsolute(name) || /^\.\.?(?:\/|$)/.test(name);
}

/**
 * Find a script source after Node misses a path request. As in the PostCSS
 * compiler, a file comes first, then the `main` target of a folder, then its
 * index file. Every candidate before the source is recorded, also those of Node.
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
  const folderOnly = /(?:^|\/)\.{0,2}$/.test(name);
  for (const folder of folders) {
    const base = path.resolve(folder, name);
    if (!paths.repositoryOwned(base)) continue;
    const main = mainTarget(paths, base);
    const candidates = [
      ...(folderOnly ? [] : fileCandidates(base, extensions)),
      ...(main === undefined
        ? []
        : [
            ...fileCandidates(main, extensions),
            ...indexCandidates(main, extensions),
          ]),
      ...indexCandidates(base, extensions),
    ];
    if (!folderOnly) recordNodeFile(base, nodeExtensions);
    if (main !== undefined) {
      recordNodeFile(main, nodeExtensions);
      recordNodeIndex(main, nodeExtensions);
    }
    recordNodeIndex(base, nodeExtensions);
    for (const named of candidates) {
      const file = paths.workspaceLookups.candidate(named);
      if (file !== undefined) return { named, file: paths.observe(file) };
      absences.add(named);
    }
  }
}

function mainTarget(paths: ModulePaths, folder: string): string | undefined {
  const manifest = path.join(folder, "package.json");
  const contents = paths.workspaceLookups.manifest(manifest, false);
  if (contents === undefined) absences.add(manifest);
  if (!contents) return;
  const [main] = parsePackageJson(contents, [], true).values("main");
  if (typeof main === "string" && main) return path.resolve(folder, main);
}

/** A built `.js`, `.mjs`, or `.cjs` name also tries each configured extension. */
function fileCandidates(base: string, extensions: readonly string[]): string[] {
  const suffix = /\.[cm]?js$/.exec(base)?.[0];
  const stems = suffix ? [base, base.slice(0, -suffix.length)] : [base];
  const [added, replaced = []] = stems.map((stem) =>
    extensions.map((extension) => stem + extension),
  );
  return [...added!, ...rewrittenFiles(base), ...replaced];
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
