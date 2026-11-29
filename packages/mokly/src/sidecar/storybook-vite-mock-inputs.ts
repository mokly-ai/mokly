import fs from "node:fs/promises";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import { inside } from "./path-scope.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";

/** A local redirect probes one filename. Package redirects search directories. */
export async function recordMockLookup(
  input: ViteInputs,
  root: string,
  file: string,
  packageName: string | null,
  redirect: string | null,
): Promise<void> {
  if (packageName === null) {
    if (!redirect)
      await recordAbsence(
        input,
        path.join(path.dirname(file), "__mocks__", path.basename(file)),
      );
    return;
  }
  const directory = path.join(root, "__mocks__", path.dirname(packageName));
  await recordPackageLookup(
    input,
    directory,
    path.basename(packageName),
    redirect,
  );
}

async function recordPackageLookup(
  input: ViteInputs,
  directory: string,
  stem: string,
  redirect: string | null,
): Promise<void> {
  const candidate = await canonicalCandidate(directory);
  if (!admitted(input, candidate.file)) return;
  input.paths.lookupDirectories.add(candidate.file);
  if (candidate.missing) {
    input.pluginInputs.set(candidate.file, null);
    return;
  }
  const entries = await fs
    .readdir(candidate.file, { withFileTypes: true })
    .catch((error: unknown) => {
      if (!missingFile(error)) throw error;
      return [];
    });
  const named = entries.filter(
    ({ name }) => path.basename(name, path.extname(name)) === stem,
  );
  if (!redirect && !named.some(({ name }) => name === stem))
    await recordAbsence(input, path.join(candidate.file, stem));
  for (const entry of named) {
    const child = path.join(candidate.file, entry.name);
    if (child === redirect) break;
    if (
      entry.isDirectory() ||
      (entry.isSymbolicLink() &&
        (await fs.stat(child).catch(() => undefined))?.isDirectory())
    )
      await recordPackageLookup(input, child, "index", redirect);
  }
}

async function recordAbsence(input: ViteInputs, file: string): Promise<void> {
  const candidate = await canonicalCandidate(file);
  if (candidate.missing && admitted(input, candidate.file))
    input.pluginInputs.set(candidate.file, null);
}

function admitted({ paths }: ViteInputs, file: string): boolean {
  return (
    inside(paths.sourceRoot, file) ||
    paths.dependencyDirectory(file) !== undefined
  );
}
