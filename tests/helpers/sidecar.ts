import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { Definitions } from "../../packages/mokly/src/generated/sidecar/Definitions.js";
import type { EntryBinding } from "../../packages/mokly/src/generated/sidecar/EntryBinding.js";
import type { MainLoad } from "../../packages/mokly/src/generated/sidecar/MainLoad.js";
import type { Operation } from "../../packages/mokly/src/generated/sidecar/Operation.js";
import type { PostcssPreparation } from "../../packages/mokly/src/generated/sidecar/PostcssPreparation.js";
import type { PrepareContextParams } from "../../packages/mokly/src/generated/sidecar/PrepareContextParams.js";
import type { ProcessCssParams } from "../../packages/mokly/src/generated/sidecar/ProcessCssParams.js";

export const sidecarFixture = path.resolve("tests/fixtures/sidecar");

export function startSidecar(
  context: TestContext,
  cwd?: string,
  env: NodeJS.ProcessEnv = process.env,
  entry = path.resolve("packages/mokly/dist/sidecar.js"),
) {
  const child = spawn(process.execPath, [entry], {
    stdio: "pipe",
    cwd,
    env: {
      ...env,
      INIT_CWD: undefined,
      npm_package_json: undefined,
      npm_config_local_prefix: undefined,
    },
  });
  context.after(() => {
    child.kill("SIGKILL");
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += String(chunk);
  });
  const operations: Array<{ operation: Operation; pid: number }> = [];
  const diagnostics: string[] = [];
  const mainLoads: MainLoad[] = [];
  let next = 0;
  const pending = new Map<
    number,
    { resolve(value: unknown): void; reject(error: Error): void }
  >();
  function receive(line: string) {
    const value = JSON.parse(line.startsWith("\x1e") ? line.slice(1) : line);
    if (value.event === "operation") {
      operations.push(value.params);
      return;
    }
    if (value.event === "mainLoad") {
      mainLoads.push(value.params);
      return;
    }
    if (value.event === "diagnostic") {
      if (typeof value.params?.message === "string")
        diagnostics.push(value.params.message);
      return;
    }
    const waiter = pending.get(value.id);
    assert.ok(waiter, `unexpected frame ${line}`);
    pending.delete(value.id);
    if (value.error)
      waiter.reject(
        Object.assign(new Error(value.error.message), {
          code: value.error.code,
          lookups: value.error.lookups,
          folders: value.error.folders,
          changedLayouts: value.error.changedLayouts,
          repositoryLoads: value.error.repositoryLoads,
        }),
      );
    else waiter.resolve(value.result);
  }
  let trailing = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    const lines = (trailing + chunk).split("\n");
    trailing = lines.pop() ?? "";
    for (const line of lines) receive(line);
  });
  child.on("exit", () => {
    for (const waiter of pending.values())
      waiter.reject(new Error(`sidecar exited: ${stderr}`));
    pending.clear();
  });
  const call = <T = unknown>(
    method: string,
    params: object = {},
    envelope: { quiet?: boolean } = {},
  ): Promise<T> => {
    const id = next++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve: (value) => resolve(value as T), reject });
      child.stdin.write(
        JSON.stringify({ id, method, params, ...envelope }) + "\n",
      );
    });
  };
  return {
    call,
    child,
    diagnostics,
    mainLoads,
    operations,
    stderr: () => stderr,
  };
}

/**
 * A request for one part. Unless `overrides` gives `fileParts`, every entry
 * module and stories file belongs to that part, as the core sends it for a
 * configuration with one part.
 */
export function bundleParams(
  overrides: Partial<BundleParams> = {},
): BundleParams {
  const params: BundleParams = {
    entryFiles: ["component.mockup.tsx", "screen.mockup.tsx", "page.mockup.ts"],
    parts: [{ renderer: "renderer.tsx" }],
    storiesFiles: ["button.stories.tsx"],
    sourceRoot: sidecarFixture,
    configurationDirectory: ".",
    repositoryRoots: [],
    moduleResolution: {
      aliases: {},
      loaders: {},
      mainFields: [],
      packageRoots: [path.resolve(".")],
      resolveExtensions: [],
    },
    ...overrides,
  };
  return { ...params, fileParts: overrides.fileParts ?? firstPart(params) };
}

/** Give every entry module and stories file of a request the first part. */
export function firstPart({
  entryFiles,
  storiesFiles,
}: Pick<BundleParams, "entryFiles" | "storiesFiles">): Record<string, number> {
  return Object.fromEntries(
    [...entryFiles, ...storiesFiles].map((file) => [file, 0]),
  );
}

export async function installBindings(
  sidecar: ReturnType<typeof startSidecar>,
  generation: string,
  entries: Record<string, EntryBinding> = {},
) {
  const definitions = await sidecar.call<Definitions>("describe", {
    generation,
  });
  const records = [
    ...definitions.screens,
    ...definitions.components,
    ...definitions.pages,
    ...definitions.folders,
    ...definitions.useCases,
  ];
  const table = Object.fromEntries(
    records.map((definition) => [
      definition.handle,
      entries[definition.handle] ?? {
        path:
          definition.path ??
          definition.slug ??
          definition.handle.split("#")[0]!.split("/").at(-1)!.split(".")[0]!,
        title: definition.title ?? "Folder",
      },
    ]),
  );
  await sidecar.call("bindings", { generation, entries: table });
  return table;
}

/**
 * Build the `prepareContext` params that the pool sends before a prepared `bundle`,
 * for a preparation of one module.
 */
export function contextParams(
  params: BundleParams,
  preparation: PostcssPreparation,
): PrepareContextParams {
  const [postcss, ...others] = preparation.modules;
  assert.ok(postcss !== undefined && others.length === 0);
  return {
    context: preparation.context,
    postcss,
    sourceRoot: params.sourceRoot,
    repositoryRoots: params.repositoryRoots,
    moduleResolution: params.moduleResolution,
  };
}

export function cssParams(
  overrides: Partial<ProcessCssParams> = {},
): ProcessCssParams {
  return {
    context: "css",
    repositoryRoots: [],
    sourceRoot: sidecarFixture,
    moduleResolution: bundleParams().moduleResolution,
    postcss: "postcss.mjs",
    sourcePath: "input.css",
    text: "",
    ...overrides,
  };
}
