import fs from "node:fs/promises";
import path from "node:path";

import { cargoLockProblems, lockedPackages } from "./cargo-lock.mjs";
import { filterCargoManifest, manifestPaths } from "./cargo-manifest.mjs";
import { isGlob } from "./copy-paths.mjs";
import { lockEntries, packageLockProblems } from "./npm-lock.mjs";
import { filterPackageManifest } from "./npm-manifest.mjs";
import { commandText, errorMessage, lastLines } from "./processes.mjs";

/** The npm command that prunes the copied lock to the public workspaces. */
const NPM_PRUNE = [
  "install",
  "--package-lock-only",
  "--ignore-scripts",
  "--no-audit",
  "--no-fund",
];

/**
 * Generate the public root manifests and lock files in the prepared folder,
 * which holds only the public files of the commit. Each generated file comes
 * from the copied file and from public data. The commit supplies only the
 * paths that it tracks and its own locks, which the new locks must match. A
 * part runs only when the copy holds its manifest. A part that fails stops,
 * and its problem joins the result.
 */
export async function generateRootFiles(copy) {
  const result = { files: [], problems: [], warnings: [] };
  const holds = new Set(copy.publicFiles);
  if (holds.has("Cargo.toml"))
    await attempt(result, () => generateCargoFiles(copy, holds, result));
  if (holds.has("package.json"))
    await attempt(result, () => generateNpmFiles(copy, holds, result));
  await attempt(result, () => checkNamedPaths(copy, result));
  return result;
}

async function attempt(result, step) {
  try {
    await step();
  } catch (error) {
    result.problems.push(errorMessage(error));
  }
}

/**
 * Filter Cargo.toml, let Cargo prune Cargo.lock, check the lock against the
 * source lock, and then drop the profile sections of unlocked packages. The
 * warnings of the last filter run name each dropped comment.
 */
async function generateCargoFiles(copy, holds, result) {
  const file = path.join(copy.folder, "Cargo.toml");
  const original = await fs.readFile(file, "utf8");
  let warnings = [];
  const write = async (rules) => {
    const filtered = filterCargoManifest(original, {
      publicFiles: copy.publicFiles,
      ...rules,
    });
    await fs.writeFile(file, filtered.text);
    warnings = filtered.warnings;
  };
  try {
    await write({});
    result.files.push("Cargo.toml");
    const metadata = ["metadata", "--format-version", "1"];
    const members = await runTool(copy, "cargo", [...metadata, "--no-deps"]);
    const usedKeys = dependencyKeys(members);
    await write({ usedKeys });
    if (!holds.has("Cargo.lock")) return;
    await runTool(copy, "cargo", metadata);
    result.files.push("Cargo.lock");
    const lock = await fs.readFile(
      path.join(copy.folder, "Cargo.lock"),
      "utf8",
    );
    const sourceLock = await sourceText(copy, "Cargo.lock");
    result.problems.push(...cargoLockProblems(sourceLock, lock));
    const locked = new Set(lockedPackages(lock).map(({ name }) => name));
    await write({ usedKeys, lockedPackages: locked });
  } finally {
    result.warnings.push(...warnings);
  }
}

/** The keys that the members use: the `rename` of each dependency, else its `name`. */
function dependencyKeys(output) {
  const keys = new Set();
  for (const member of listField(JSON.parse(output), "packages"))
    for (const dependency of listField(member, "dependencies")) {
      const key = dependency?.rename ?? dependency?.name;
      if (typeof key !== "string")
        throw new Error("cargo metadata printed a dependency without a name");
      keys.add(key);
    }
  return keys;
}

function listField(value, field) {
  const list =
    value !== null && typeof value === "object" ? value[field] : undefined;
  if (!Array.isArray(list))
    throw new Error(`cargo metadata printed no ${field} list`);
  return list;
}

/** Filter package.json, let npm prune package-lock.json, and check the lock. */
async function generateNpmFiles(copy, holds, result) {
  const file = path.join(copy.folder, "package.json");
  const original = JSON.parse(await fs.readFile(file, "utf8"));
  const filtered = filterPackageManifest(original, {
    trackedFiles: copy.trackedFiles,
    publicFiles: copy.publicFiles,
    packageNames: await packageNames(copy),
  });
  result.warnings.push(...filtered.warnings);
  await fs.writeFile(file, `${JSON.stringify(filtered.manifest, null, 2)}\n`);
  result.files.push("package.json");
  await checkNpmVersion(copy, original, result);
  if (!holds.has("package-lock.json")) return;
  await runTool(copy, "npm", NPM_PRUNE);
  result.files.push("package-lock.json");
  const lockFile = path.join(copy.folder, "package-lock.json");
  const lock = JSON.parse(await fs.readFile(lockFile, "utf8"));
  const sourceLock = JSON.parse(await sourceText(copy, "package-lock.json"));
  result.problems.push(...packageLockProblems(sourceLock, lock, copy.paths));
}

/** The name in each public package.json below the root, by its folder. */
async function packageNames(copy) {
  const names = new Map();
  for (const name of copy.publicFiles) {
    if (name === "package.json" || path.posix.basename(name) !== "package.json")
      continue;
    const file = path.join(copy.folder, name);
    if ((await fs.lstat(file)).isSymbolicLink()) continue;
    try {
      const manifest = JSON.parse(await fs.readFile(file, "utf8"));
      if (typeof manifest?.name === "string")
        names.set(path.posix.dirname(name), manifest.name);
    } catch {
      // A test fixture can hold a package.json that is not JSON. It names no workspace.
    }
  }
  return names;
}

async function checkNpmVersion(copy, manifest, result) {
  const field = manifest?.packageManager;
  const pin = /^npm@([^+\s]+)/.exec(typeof field === "string" ? field : "");
  if (pin === null) return;
  const version = (await runTool(copy, "npm", ["--version"])).trim();
  if (version !== pin[1])
    result.warnings.push(
      `npm --version prints ${version}, but packageManager pins npm ${pin[1]}; the pinned npm can write another package-lock.json`,
    );
}

/**
 * Each path that a generated file names exists in the copy: a `path` of
 * Cargo.toml, a workspace of package.json, and a key or a link target of
 * package-lock.json. A path under a `node_modules` folder is a place that npm
 * installs to, not a path of the copy.
 */
async function checkNamedPaths(copy, result) {
  const read = (file) => fs.readFile(path.join(copy.folder, file), "utf8");
  const named = [];
  if (result.files.includes("Cargo.toml"))
    for (const name of manifestPaths(await read("Cargo.toml")))
      named.push(["Cargo.toml", name]);
  if (result.files.includes("package.json"))
    for (const entry of JSON.parse(await read("package.json")).workspaces ?? [])
      if (!isGlob(entry)) named.push(["package.json", entry]);
  if (result.files.includes("package-lock.json")) {
    const lock = JSON.parse(await read("package-lock.json"));
    for (const [key, entry] of lockEntries(lock, "package-lock.json")) {
      if (key !== "") named.push(["package-lock.json", key]);
      if (entry.link === true && typeof entry.resolved === "string")
        named.push(["package-lock.json", entry.resolved]);
    }
  }
  for (const [file, name] of named)
    if (!name.split("/").includes("node_modules") && !copy.paths.holds(name))
      result.problems.push(
        `${file} names ${name}, which the copy does not hold`,
      );
}

async function runTool(copy, tool, args) {
  const run = await copy.runner(tool, args, copy.folder);
  if (run.status !== 0)
    throw new Error(
      `${commandText(tool, args)} failed in the prepared copy with exit status ${run.status}:\n${lastLines(run.stderr)}`,
    );
  return run.stdout;
}

/** A root file of the commit, which the new lock must match. */
async function sourceText(copy, file) {
  const text = await copy.snapshot.read(file);
  if (text === undefined)
    throw new Error(
      `commit ${copy.snapshot.short} of the source holds no ${file}`,
    );
  return text;
}
