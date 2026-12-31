import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as vite from "vite";

import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { ViteLookup } from "../packages/mokly/src/sidecar/vite-resolution.js";
import type { ViteResolve } from "../packages/mokly/src/sidecar/vite-resolve-dispatch.js";
import { resolveViteStylesheet } from "../packages/mokly/src/sidecar/vite-stylesheet-lookup.js";

import { bundleParams } from "./helpers/sidecar.js";

interface Reader {
  entry: "index.js" | "style.css";
  read(
    lookup: ViteLookup,
    name: string,
    importer: string,
  ): Promise<string | undefined>;
}

/**
 * A base side whose installed `fixture-host` imports two packages. The working
 * tree installs `fixture-nested` below `fixture-host`, and a hoisted copy in
 * its own `node_modules`, which the package root `working` reaches. The nested
 * copy must win, because the package roots only "supplement the setup's
 * lookup as the last fallback" (`docs/protocol/mokly-vite-adapter.md:184-186`).
 * A copy of `fixture-outside` lies above the selected installation, outside
 * the allowed roots, and the configured package root `extra` holds another
 * copy. As in `tests/fixtures/vite_lookup.ts`, the configured root comes first.
 */
async function baseLayout(context: TestContext) {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), "mokly-vite-roots-")),
  );
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const working = path.join(root, "working");
  const extraction = path.join(root, "extraction");
  const extra = path.join(root, "extra");
  const host = path.join(working, "node_modules/fixture-host");
  const copies = {
    nested: path.join(host, "node_modules/fixture-nested"),
    hoisted: path.join(working, "node_modules/fixture-nested"),
    outside: path.join(root, "node_modules/fixture-outside"),
    configured: path.join(extra, "node_modules/fixture-outside"),
  };
  for (const directory of [host, ...Object.values(copies)]) {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(
      path.join(directory, "package.json"),
      JSON.stringify({ name: path.basename(directory), main: "index.js" }),
    );
    await fs.writeFile(path.join(directory, "index.js"), "");
    await fs.writeFile(path.join(directory, "style.css"), "");
  }
  // Manifests end each search for an existing importer inside the layout.
  for (const directory of [root, working])
    await fs.writeFile(path.join(directory, "package.json"), "{}");
  await fs.mkdir(extraction);
  const paths = await ModulePaths.create({
    sourceRoot: extraction,
    repositoryRoots: [working],
    moduleResolution: {
      ...bundleParams().moduleResolution,
      dependencyRoot: working,
      packageRoots: [extra, working],
    },
  });
  return { root, host, copies, lookup: new ViteLookup(paths, extraction) };
}

/** Give the lookup a server environment, which `nodeEntry` needs. */
async function bindVite(
  context: TestContext,
  lookup: ViteLookup,
  root: string,
) {
  const config = await vite.resolveConfig(
    {
      configFile: false,
      envDir: false,
      css: { postcss: {} },
      root,
      logLevel: "silent",
      cacheDir: path.join(root, ".vite"),
      environments: {
        inline: {
          consumer: "server",
          resolve: { external: true, mainFields: [], conditions: ["node"] },
        },
      },
    },
    "serve",
  );
  const environment = vite.createRunnableDevEnvironment("inline", config, {
    hot: false,
    runnerOptions: { hmr: false },
  });
  lookup.bind(vite, environment);
  await environment.init();
  context.after(() => environment.close());
}

async function nodeFile(specifier: string, importer: string) {
  try {
    return createRequire(importer).resolve(specifier);
  } catch (error) {
    const missing =
      error instanceof Error &&
      "code" in error &&
      error.code === "MODULE_NOT_FOUND";
    if (missing) return undefined;
    throw error;
  }
}

const nodeDispatch: ViteResolve = async ({ target, candidate }) => {
  const id = await nodeFile(target, candidate);
  return id === undefined ? null : { id, external: false };
};

const readers: Record<string, Reader> = {
  config: {
    entry: "index.js",
    read: async (lookup, name, importer) =>
      fileURLToPath(
        lookup.sync(
          name,
          importer,
          (specifier, parent) =>
            pathToFileURL(createRequire(parent).resolve(specifier)).href,
        ),
      ),
  },
  module: {
    entry: "index.js",
    read: async (lookup, name, importer) =>
      (await lookup.resolveFromHook(name, importer, nodeDispatch))?.resolved.id,
  },
  external: {
    entry: "index.js",
    read: async (lookup, name, importer) =>
      (await lookup.nodeEntry(name, importer))?.resolved.id,
  },
  stylesheet: {
    entry: "style.css",
    read: (lookup, name, importer) =>
      resolveViteStylesheet(
        lookup,
        `${name}/style.css`,
        importer,
        nodeFile,
        nodeFile,
        nodeFile,
        {},
      ),
  },
};

const cases = [
  {
    name: "keeps the copy below the importer over the hoisted copy, as the package roots come last",
    package: "fixture-nested",
    selects: "nested",
  },
  {
    name: "skips the copy above the installation for the configured root",
    package: "fixture-outside",
    selects: "configured",
  },
] as const;

/** The file that a reader selects, or the reason that it selects none. */
async function selected(run: () => Promise<string | undefined>) {
  try {
    return (await run()) ?? "no file";
  } catch (error) {
    return `error: ${error instanceof Error ? error.message : String(error)}`;
  }
}

test("a Vite base lookup keeps an installed importer's own result only inside the allowed roots", async (context) => {
  const layout = await baseLayout(context);
  await bindVite(context, layout.lookup, layout.root);
  for (const [name, reader] of Object.entries(readers))
    for (const item of cases)
      await context.test(`${name} reader ${item.name}`, async () => {
        const importer = path.join(layout.host, reader.entry);
        assert.equal(
          await selected(() =>
            reader.read(layout.lookup, item.package, importer),
          ),
          path.join(layout.copies[item.selects], reader.entry),
        );
      });
});
