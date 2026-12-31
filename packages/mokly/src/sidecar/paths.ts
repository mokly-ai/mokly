import fs from "node:fs/promises";
import path from "node:path";

import type { Plugin, PluginBuild } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { detail } from "./errors.js";
import { recordFailedReads } from "./failed-lookups.js";
import {
  importPath,
  resolveImport,
  sideRequire,
} from "./importer-resolution.js";
import type { MainSide } from "./load-storybook-main.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { directStorybookInputs } from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import { storybookFrameworks } from "./storybook-main.js";
import type { StorybookMainCache } from "./storybook-main.js";

export interface ConsumerRequire extends NodeJS.Require {
  peerPlugin: Plugin;
  snapshot(): Record<string, string | null>;
  resolvePeer(name: string): Promise<string>;
  /** Load the framework lookup. `request` keeps the files that a failed one read. */
  loadStorybook(
    cache: StorybookMainCache,
    side: MainSide,
    request?: ModulePaths,
  ): Promise<void>;
  storybook(): Awaited<ReturnType<typeof storybookFrameworks>> | undefined;
}

export async function consumerDirectory(
  params: Pick<BundleParams, "sourceRoot" | "configurationDirectory">,
): Promise<string> {
  const directory = path.resolve(
    params.sourceRoot,
    params.configurationDirectory,
  );
  if (!inside(params.sourceRoot, await fs.realpath(directory)))
    throw new Error("configuration directory is outside sourceRoot");
  return directory;
}

/**
 * Resolve peers from the configuration directory under this side's policy.
 * `observers` hold the plugins that record the lookups of the compile.
 */
export async function consumerRequire(
  params: BundleParams,
  paths: ModulePaths,
  mainLoad?: StorybookMainCache | "deferred",
  observers: readonly Plugin[] = [],
): Promise<ConsumerRequire> {
  const directory = await consumerDirectory(params);
  const native = sideRequire(paths, path.join(directory, "package.json"));
  const peers = new Map<string, string | Error>();
  let resolver: PluginBuild | undefined;
  let storybook: ReturnType<ConsumerRequire["storybook"]>;
  let directInputs: StorybookInputs = new Map();
  const names = [
    "react",
    "react/package.json",
    "react/jsx-runtime",
    "react-dom",
    "react-dom/server",
    "@storybook/react",
    "@emotion/cache",
    "@emotion/server/create-instance",
  ];
  const peer = async (
    builder: PluginBuild,
    name: string,
    from: string,
  ): Promise<string | Error> => {
    const resolved = await resolveImport(paths, builder, name, {
      resolveDir: from,
      kind: "require-call",
      pluginData: "consumer-peer",
    });
    if (resolved.errors.length)
      return Object.assign(
        new Error(
          `could not resolve ${name} from configuration directory: ${resolved.errors.map((error) => error.text).join("; ")}`,
        ),
        { code: "MODULE_NOT_FOUND" },
      );
    try {
      return await importPath(paths, name, resolved);
    } catch (error) {
      return Object.assign(new Error(detail(error)), {
        code: "MODULE_NOT_FOUND",
      });
    }
  };
  const lookup = (name: string, from: string) =>
    withNodeConditions(resolver!, observers, (builder) =>
      peer(builder, name, from),
    );
  const load = (names: string[]) =>
    withNodeConditions(resolver!, observers, (builder) =>
      Promise.all(
        names.map(async (name) =>
          peers.set(name, await peer(builder, name, directory)),
        ),
      ),
    );
  const resolve = (name: string) => {
    const found = peers.get(name);
    if (found instanceof Error) throw found;
    return found ?? native.resolve(name);
  };
  const loadStorybook: ConsumerRequire["loadStorybook"] = async (
    cache,
    side,
    request = paths,
  ) => {
    const react = peers.get("@storybook/react");
    if (!params.storiesFiles.length || !(react instanceof Error)) return;
    try {
      storybook = await storybookFrameworks(
        params,
        paths,
        directory,
        lookup,
        cache,
        react,
        side,
        directInputs,
      );
    } catch (error) {
      // A process that still runs can write each file later, which would start the lookup again
      // without end.
      const loads = await Promise.all(cache.values());
      if (!loads.some(({ running }) => running))
        await recordFailedReads(request, directInputs);
      throw error;
    }
  };
  const require = ((name: string) => native(resolve(name))) as ConsumerRequire;
  const peerPlugin: Plugin = {
    name: "consumer-peers",
    setup(builder) {
      builder.onStart(async () => {
        resolver = builder;
        if (mainLoad && params.storiesFiles.length)
          directInputs = await directStorybookInputs(paths, directory);
        await load(names);
        if (mainLoad && mainLoad !== "deferred")
          await loadStorybook(mainLoad, params);
      });
      builder.onEnd(() => {
        resolver = undefined;
      });
    },
  };
  Object.assign(require, native, {
    peerPlugin,
    snapshot: () =>
      Object.fromEntries(
        [...peers].map(([name, value]) => [
          name,
          typeof value === "string" ? value : null,
        ]),
      ),
    resolve,
    loadStorybook,
    storybook: () => storybook,
    async resolvePeer(name: string) {
      if (!peers.has(name)) await load([name]);
      try {
        return resolve(name);
      } catch (error) {
        missingImports(paths).record(name, paths.configurationDirectory);
        throw error;
      }
    },
  });
  return require;
}

/**
 * Node loads the peers, so esbuild's default `module` condition must not select them.
 * A build without its own conditions therefore resolves them in a nested build.
 */
async function withNodeConditions<T>(
  build: PluginBuild,
  observers: readonly Plugin[],
  run: (build: PluginBuild) => Promise<T>,
): Promise<T> {
  if (build.initialOptions.conditions) return run(build);
  let outcome: { value: T } | undefined;
  await build.esbuild.build({
    ...build.initialOptions,
    entryPoints: [],
    stdin: { contents: "" },
    conditions: [],
    plugins: [
      ...observers,
      {
        name: "consumer-peer-lookup",
        setup(builder) {
          builder.onStart(async () => {
            outcome = { value: await run(builder) };
          });
        },
      },
    ],
  });
  if (!outcome) throw new Error("consumer peer lookup did not run");
  return outcome.value;
}

export async function confinedFile(
  root: string,
  file: string,
): Promise<string> {
  const resolved = await fs.realpath(path.resolve(root, file));
  if (!inside(await fs.realpath(root), resolved))
    throw new Error(`source is outside sourceRoot: ${file}`);
  if (!(await fs.stat(resolved)).isFile())
    throw new Error(`source is not a regular file: ${file}`);
  return resolved;
}
