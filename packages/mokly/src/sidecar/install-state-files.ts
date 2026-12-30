import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { deserialize } from "node:v8";
import { gunzipSync } from "node:zlib";

/** A file that a package manager writes at the end of an install. It can be absent. */
export interface InstallStateFile {
  file: string;
  /**
   * What the bytes say about the installation, for a file whose bytes also depend on the folder
   * of the checkout. `folder_bound` in `crates/mokly-render/src/source_paths.rs` lists these files.
   */
  content?: (bytes: Buffer) => unknown;
}

/**
 * The state files of a `node_modules` folder. `SystemInstallInputs` in
 * `crates/mokly-compare/src/install_inputs.rs` lists the same files for a kept base.
 */
export function installStateFiles(root: string): InstallStateFile[] {
  const files: InstallStateFile[] = [
    { file: path.join(root, ".package-lock.json"), content: unnamedLock },
    { file: path.join(root, ".pnpm", "lock.yaml") },
    { file: path.join(root, ".yarn-integrity") },
    { file: path.join(root, ".yarn-state.yml") },
    {
      file: path.join(path.dirname(root), ".yarn", "install-state.gz"),
      content: resolvedBuilds,
    },
  ];
  const store = virtualStore(root);
  const lock = store && path.join(store, "lock.yaml");
  if (lock && files.every(({ file }) => file !== lock))
    files.push({ file: lock });
  return files;
}

/** The digest of what a present state file says, equal in equal checkouts. */
export function installStateDigest(
  { content }: InstallStateFile,
  bytes: Buffer,
): string {
  let said: string | Buffer = bytes;
  try {
    if (content) said = JSON.stringify(content(bytes));
  } catch {
    // Another version of the package manager can write another format.
  }
  return createHash("sha256").update(said).digest("hex");
}

/** npm uses the name of the folder for a project without a name. */
function unnamedLock(bytes: Buffer): unknown {
  return { ...(JSON.parse(bytes.toString()) as object), name: undefined };
}

/**
 * The resolved packages, and those whose install scripts ended. Yarn Berry writes its other state
 * file before it runs these scripts, and only with the `node-modules` linker. The value of each
 * build names the folder of the checkout.
 */
function resolvedBuilds(bytes: Buffer): unknown {
  const { storedResolutions, storedBuildState } = deserialize(
    gunzipSync(bytes),
  ) as Record<"storedResolutions" | "storedBuildState", Map<string, string>>;
  return [
    [...storedResolutions].map(String).sort(),
    [...storedBuildState.keys()].sort(),
  ];
}

/** The virtual store of pnpm, which holds its state file. A project can choose the folder. */
function virtualStore(root: string): string | undefined {
  try {
    const text = fs.readFileSync(path.join(root, ".modules.yaml"), "utf8");
    // pnpm writes this file as JSON or as YAML.
    const [, , json, single, plain] =
      /^\s*(["']?)virtualStoreDir\1\s*:\s*(?:("(?:[^"\\]|\\.)*")|'([^']*)'|(.*?))\s*,?\s*$/m.exec(
        text,
      ) ?? [];
    const folder = json ? (JSON.parse(json) as string) : (single ?? plain);
    return folder && path.resolve(root, folder);
  } catch {
    return undefined;
  }
}
