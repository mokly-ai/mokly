import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";

import { bunPath, bunProgram } from "./base_manager_tools.js";
import { coldBaseFixture } from "./cold_base_fixture.js";
import { localRegistry } from "./local_registry.js";
import { git, write } from "./static_changes.js";

const execute = promisify(execFile);
const dependency = "mokly-cold-dependency";
const token = "user-registry-token";
const script = `node -e "require('node:fs').writeFileSync('lifecycle-ran', 'unexpected')"`;

/**
 * A cold base of a Bun workspace with the isolated linker. Its locked
 * dependency comes from a local registry: the project `.npmrc` selects the
 * registry and the user `.npmrc` holds its token. Its `bunfig.toml` also
 * turns on Bun's global store, which links each package into the Bun cache.
 * The branch moves the dependency from 1.0.0 to 2.0.0, so it changes
 * `bun.lock`. It also edits a source file and the workspace member. The base
 * `.env` names a Bun cache outside the private entry, which Bun 1.2.0 to 1.4.3
 * would use, because they load that file also with `--no-env-file`.
 */
export async function baseBunFixture(context: TestContext) {
  const bun = await bunProgram();
  assert.ok(bun, "Bun must be on the PATH, as the Viewer suite requires");
  const fixture = await coldBaseFixture(2, context, { install: false });
  const { root, cache } = fixture;
  const registry = await localRegistry(
    context,
    dependency,
    await Promise.all(
      ["1.0.0", "2.0.0"].map(async (version) => ({
        version,
        tarball: await fs.readFile(
          path.join(root, `vendor/dependency-${version}.tgz`),
        ),
      })),
    ),
    token,
  );
  await git(root, "checkout", "HEAD", "--", "specs/source-value.ts");
  await fs.rm(path.join(root, "package-lock.json"));
  const home = path.join(root, ".context/manager-home");
  for (const directory of [home, cache])
    await write(
      directory,
      ".npmrc",
      `//127.0.0.1:${registry.port}/:_authToken=${token}\n`,
    );
  await write(root, ".npmrc", `registry=${registry.url}/\n`);
  await write(
    root,
    "bunfig.toml",
    '[install]\nlinker = "isolated"\nglobalStore = true\n',
  );
  await write(
    root,
    "packages/local/package.json",
    JSON.stringify({
      name: "local-workspace",
      version: "1.0.0",
      main: "index.js",
      scripts: { postinstall: script },
    }),
  );
  await write(
    root,
    "packages/local/index.js",
    "module.exports = 'Base workspace';",
  );
  await write(
    root,
    "specs/workspace.mockup.ts",
    `import {definePage} from '@mokly/mokly';
import value from 'local-workspace';
export const page = definePage({title: 'Workspace', description: '', relatedDocs: [],
render: () => '<!doctype html><html><head><title>Workspace</title></head><body><h1>' + value + '</h1></body></html>'});`,
  );
  const manifest = (version: string) =>
    JSON.stringify({
      name: "cold-base-fixture",
      version: "1.0.0",
      private: true,
      workspaces: ["packages/*"],
      dependencies: { [dependency]: version, "local-workspace": "workspace:*" },
      scripts: { preinstall: script, postinstall: script },
    });
  // The npm test runner exports its own registry and user configuration.
  const env = Object.fromEntries(
    Object.entries(fixture.env).filter(
      ([key]) => !/^(npm_config_|yarn_|bun_)/iu.test(key),
    ),
  );
  // The branch install keeps its packages in its own `node_modules`.
  const owner = {
    ...env,
    HOME: home,
    USERPROFILE: home,
    BUN_INSTALL_CACHE_DIR: path.join(root, ".context/bun-cache"),
    BUN_INSTALL_GLOBAL_STORE: "0",
  };
  await write(root, "package.json", manifest("1.0.0"));
  await execute(bun, ["install", "--ignore-scripts"], {
    cwd: root,
    env: owner,
  });
  const environmentCache = path.join(path.dirname(root), "environment-cache");
  const environment = `BUN_INSTALL_CACHE_DIR=${environmentCache.split(path.sep).join("/")}`;
  await write(root, ".env", environment);
  // A static build keeps base snapshots only when an entry is removed or a
  // row compares, and these entries are pages.
  await write(root, "specs/retired.md", "# Retired document\n");
  await git(root, "add", "-A");
  await git(root, "commit", "-qm", "Bun base fixture");
  const base = await git(root, "rev-parse", "HEAD");
  await fs.rm(path.join(root, "specs/retired.md"));
  await write(root, "package.json", manifest("2.0.0"));
  await execute(bun, ["install", "--ignore-scripts"], {
    cwd: root,
    env: owner,
  });
  await write(
    root,
    "specs/source-value.ts",
    "export const value = 'Working source';",
  );
  await write(
    root,
    "packages/local/index.js",
    "module.exports = 'Working workspace';",
  );
  registry.requests.length = 0;
  // The installs above take their cache from the process. Start without this
  // folder all the same, so that only the build can create it.
  await fs.rm(environmentCache, { recursive: true, force: true });
  const PATH = await bunPath(root, bun);
  return {
    ...fixture,
    base,
    registry,
    environment,
    environmentCache,
    env: {
      ...env,
      ...Object.fromEntries(
        Object.keys(process.env)
          .filter((key) => key.toLowerCase() === "path")
          .map((key) => [key, PATH]),
      ),
      PATH,
      HTTP_PROXY: "http://127.0.0.1:9",
      HTTPS_PROXY: "http://127.0.0.1:9",
      NO_PROXY: "127.0.0.1,localhost",
    },
  };
}
