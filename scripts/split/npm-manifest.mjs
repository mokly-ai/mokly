import { copyPaths, foldersHolding, matchFolders } from "./copy-paths.mjs";
import { filterScripts } from "./npm-scripts.mjs";

/**
 * Filter the root package.json for the public copy:
 *
 * - `workspaces` keeps each folder with a public `package.json`, and each
 *   glob that matches one. The public workspaces are those folders and the
 *   names in their `package.json` files.
 * - The scripts go through the script filter of `npm-scripts.mjs`.
 *
 * Each dropped workspace gives a warning.
 */
export function filterPackageManifest(
  manifest,
  { trackedFiles, publicFiles, packageNames },
) {
  const object = jsonObject(manifest, "package.json");
  const result = { ...object };
  const warnings = [];
  const folders = new Set();
  if (object.workspaces !== undefined) {
    const packages = foldersHolding(publicFiles, "package.json");
    result.workspaces = stringList(object.workspaces).filter((entry) => {
      const matched = matchFolders(entry, packages);
      for (const folder of matched) folders.add(folder);
      if (matched.length === 0)
        warnings.push(
          `package.json: dropped the workspace ${entry}, because the copy holds no package.json at it`,
        );
      return matched.length > 0;
    });
  }
  const workspaces = new Set(folders);
  for (const folder of folders) {
    const name = packageNames.get(folder);
    if (name !== undefined) workspaces.add(name);
  }
  if (object.scripts !== undefined) {
    const paths = copyPaths(trackedFiles, publicFiles);
    const scripts = stringRecord(object.scripts);
    result.scripts = filterScripts(scripts, workspaces, paths, warnings);
  }
  return { manifest: result, warnings };
}

function jsonObject(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error(`${label} is not a JSON object`);
  return value;
}

function stringList(value) {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string"))
    throw new Error("package.json: workspaces is not a list of strings");
  return value;
}

function stringRecord(value) {
  const object = jsonObject(value, "package.json: scripts");
  if (Object.values(object).some((entry) => typeof entry !== "string"))
    throw new Error("package.json: scripts holds a value that is not a string");
  return object;
}
