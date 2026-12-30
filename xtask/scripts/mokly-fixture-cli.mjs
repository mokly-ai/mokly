// The CLI build of the export captures: the workspace CLI with the fixture
// placeholder version, so that no release number reaches a fixture byte.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { cp, mkdir, readdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { FIXTURE_VERSION } from "./mokly-fixture-normalize.mjs";
import { encode, json } from "./mokly-fixture-runtime.mjs";

/**
 * Build the native binary with the placeholder version in a private
 * directory, and give the built sidecar the same version there. Both stay
 * outside the workspace packages, so a normal or a release build never finds
 * them.
 */
export async function fixtureCli(packageRoot, directory) {
  const installed = realpathSync(packageRoot);
  const workspace = dirname(dirname(installed));
  return {
    binary: await fixtureBinary(workspace, directory),
    packageRoot: await fixturePackage(workspace, installed, directory),
  };
}

async function fixtureBinary(workspace, directory) {
  const { error, status } = spawnSync(
    "cargo",
    ["xtask", "build-native", "--fixture-output", directory],
    { cwd: workspace, stdio: "inherit" },
  );
  if (error) throw error;
  assert.equal(status, 0, "The build of the fixture Mokly binary failed.");
  const target = join(directory, "placeholder-version");
  const name = process.platform === "win32" ? "mokly.exe" : "mokly";
  const built = (await readdir(target))
    .map((triple) => join(target, triple, "debug", name))
    .filter((path) => existsSync(path));
  assert.equal(built.length, 1, "Expected one fixture Mokly binary.");
  return built[0];
}

/**
 * Copy the built package, because the sidecar reads its version from the
 * `package.json` beside its real path. The copy resolves its dependencies
 * through links to the installed ones.
 */
async function fixturePackage(workspace, installed, directory) {
  const copy = join(directory, "packages/mokly");
  await mkdir(copy, { recursive: true });
  await cp(join(installed, "dist"), join(copy, "dist"), { recursive: true });
  const manifest = await json(join(installed, "package.json"));
  await writeFile(
    join(copy, "package.json"),
    encode({ ...manifest, version: FIXTURE_VERSION }),
  );
  for (const folder of ["", "packages", "packages/mokly"]) {
    const dependencies = join(workspace, folder, "node_modules");
    if (existsSync(dependencies))
      await symlink(
        dependencies,
        join(directory, folder, "node_modules"),
        "junction",
      );
  }
  return copy;
}
