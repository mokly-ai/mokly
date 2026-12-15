// The frozen viewer client that the export captures use instead of the
// workspace viewer build, and the native binary that reads it.
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";

import { filePaths, pack, readArchive } from "./mokly-fixture-artifacts.mjs";
import { json } from "./mokly-fixture-runtime.mjs";

/** The frozen client archive beside the frozen fixture sources. */
export const viewerArchive = "viewer-client.tar.gz";

/**
 * Write the frozen client into a private directory with the layout of the
 * `@mokly/viewer` browser build, so the CLI reads it as its viewer build.
 */
export async function unpackViewer(tar, archive, directory) {
  const files = await readArchive(
    tar,
    await readFile(archive),
    "frozen viewer",
  );
  for (const [path, bytes] of files) {
    assert(
      !isAbsolute(path) && !path.split("/").includes(".."),
      `Unsafe frozen viewer path: ${path}`,
    );
    await mkdir(dirname(join(directory, path)), { recursive: true });
    await writeFile(join(directory, path), bytes);
  }
  return directory;
}

/**
 * Replace the frozen client with the browser build of the workspace viewer:
 * its module inventory and modules, the shell stylesheet, and the assets with
 * the font licence. It packs a private copy, so the build output keeps its
 * file modes.
 */
export async function refreshViewer(tar, dist, archive, scratch) {
  const paths = [
    "browser.manifest.json",
    "shell.css",
    ...(await filePaths(dist, "browser")),
    ...(await filePaths(dist, "assets")),
  ].sort();
  for (const path of paths) {
    await mkdir(dirname(join(scratch, path)), { recursive: true });
    await copyFile(join(dist, path), join(scratch, path));
  }
  await pack(tar, scratch, archive, paths);
}

/**
 * The binary that the shim runs on this host: the one installed optional
 * native package of `@mokly/mokly` whose npm `os` and `cpu` fields name it.
 */
export async function nativeBinary(packageRoot) {
  const manifest = join(packageRoot, "package.json");
  const require = createRequire(manifest);
  const hosts = [];
  for (const name of Object.keys((await json(manifest)).optionalDependencies)) {
    let path;
    try {
      path = require.resolve(`${name}/package.json`);
    } catch {
      continue;
    }
    const native = await json(path);
    if (
      native.os.includes(process.platform) &&
      native.cpu.includes(process.arch)
    )
      hosts.push(dirname(path));
  }
  assert.equal(
    hosts.length,
    1,
    "Expected one installed native Mokly package for this host. Run npm ci and npm run build.",
  );
  return join(
    hosts[0],
    "bin",
    process.platform === "win32" ? "mokly.exe" : "mokly",
  );
}
