import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../../packages/mokly/src/generated/sidecar/BundleParams.js";
import { jsonObject } from "../../../packages/mokly/src/sidecar/config-json.js";
import { bundleParams, startSidecar } from "../../helpers/sidecar.js";

interface ViteFixture {
  root: string;
  parent: string;
  params: BundleParams;
  output: string;
}

export type ViteTestPackage = "vite" | "vite-floor";

const require = createRequire(import.meta.url);

export function viteTestVersion(vite: ViteTestPackage): string {
  const manifest: unknown = require(`${vite}/package.json`);
  assert.ok(jsonObject(manifest) && typeof manifest.version === "string");
  return manifest.version;
}

export function testViteVersions(
  name: string,
  run: (context: TestContext, vite: ViteTestPackage) => Promise<void>,
): void {
  test(name, (context) => run(context, "vite"));
  test(`${name} at the Vite floor`, (context) => run(context, "vite-floor"));
}

export async function viteFixture(
  context: TestContext,
  vite: ViteTestPackage = "vite",
): Promise<ViteFixture> {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-vite-"));
  context.after(() => fs.rm(parent, { recursive: true, force: true }));
  const root = path.join(parent, "app");
  await fs.cp(path.resolve("tests/fixtures/vite"), root, {
    recursive: true,
    filter: (file) => path.basename(file) !== "support.ts",
  });
  if (vite === "vite-floor") await linkViteFloor(root);
  else
    await fs.symlink(
      path.resolve("node_modules"),
      path.join(root, "node_modules"),
      "junction",
    );
  const params = bundleParams({
    vite: true,
    sourceRoot: root,
    entryFiles: ["src/screen.mockup.tsx"],
    parts: [{ renderer: "src/renderer.jsx" }],
    storiesFiles: [],
  });
  if (vite === "vite-floor") params.moduleResolution.packageRoots.unshift(root);
  return { root, parent, params, output: path.join(root, ".context/output") };
}

async function linkViteFloor(root: string): Promise<void> {
  const modules = path.join(root, "node_modules");
  await fs.mkdir(modules);
  for (const [name, installed] of [
    ["vite", "vite-floor"],
    ["react", "react"],
    ["react-dom", "react-dom"],
  ] as const)
    await fs.symlink(
      path.resolve("node_modules", installed),
      path.join(modules, name),
      "junction",
    );
  await fs.writeFile(
    path.join(root, "vite.config.ts"),
    `import { resolve } from 'node:path';
      import { defineConfig } from 'vite';
      export default defineConfig({ resolve: { alias: {
        '@fixture/message': resolve(import.meta.dirname, 'src/message.js'),
      } } });`,
  );
}

export async function viteFixtureWorker(
  context: TestContext,
  root: string,
  env?: NodeJS.ProcessEnv,
): Promise<{
  readonly sidecar: ReturnType<typeof startSidecar>;
  replaceWorker(): Promise<void>;
}> {
  const start = async () => {
    const worker = startSidecar(context, root, env);
    await worker.call("hello");
    return worker;
  };
  let worker = await start();
  return {
    get sidecar() {
      return worker;
    },
    async replaceWorker() {
      await worker.call("shutdown");
      worker = await start();
    },
  };
}

export async function noViteProject(
  context: TestContext,
): Promise<BundleParams> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-no-vite-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  return bundleParams({
    vite: true,
    sourceRoot: root,
    entryFiles: [],
    parts: [{}],
    storiesFiles: [],
    moduleResolution: { ...bundleParams().moduleResolution, packageRoots: [] },
  });
}

export function viteScreenFile(output: string): string {
  return path.join(output, "static/mokly-generated/vite/index.mobile.html");
}

export async function viteFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string) => {
    for (const entry of await fs.readdir(path.join(root, directory), {
      withFileTypes: true,
    })) {
      const file = path.join(directory, entry.name);
      files.push(file);
      if (entry.isDirectory()) await visit(file);
    }
  };
  await visit("");
  for (const cache of ["node_modules/.vite", "node_modules/.vite-temp"]) {
    try {
      files.push(
        cache,
        ...(await fs.readdir(path.join(root, cache), { recursive: true })),
      );
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
      ))
        throw error;
    }
  }
  return files.sort();
}
