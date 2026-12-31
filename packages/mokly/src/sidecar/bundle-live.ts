import path from "node:path";

import type { build } from "esbuild";

import type { BundleLiveParams } from "../generated/sidecar/BundleLiveParams.js";
import type { BundleLiveResult } from "../generated/sidecar/BundleLiveResult.js";
import type { LivePartResult } from "../generated/sidecar/LivePartResult.js";

import { BaseCopies } from "./base-copies.js";
import { bundleDetail } from "./bundle-errors.js";
import { consumerOptions } from "./bundle-options.js";
import type { Generation } from "./bundle.js";
import { SidecarError } from "./errors.js";
import { unavailableViews } from "./live-import-graph.js";
import { liveEntry, liveModules, splitHandle } from "./live-modules.js";
import { moduleFiles } from "./module-files.js";
import { ModulePaths } from "./module-paths.js";
import { planNative } from "./native-plan.js";
import { nativeLogOverride, nativeResolveFilter } from "./native-resolution.js";
import type { Resolution } from "./native-resolution.js";
import { partOfFile } from "./part-renderers.js";
import { consumerDirectory } from "./paths.js";
import { consumerPlugins } from "./plugins.js";
import type { BundleInputs } from "./plugins.js";
import { PlanLookup } from "./resolution-plan.js";
import { FRAME_LIMIT } from "./transport.js";

export async function bundleLive(
  request: BundleLiveParams,
  generation: Generation | undefined,
  compile: typeof build,
): Promise<BundleLiveResult> {
  if (!generation)
    throw new SidecarError(
      "bundle-failed",
      "browser compile requires a loaded generation",
    );
  const parts: LivePartResult[] = [];
  let remaining = FRAME_LIMIT - 64 - request.parts.length * 128;
  for (const part of request.parts) {
    const result = await compilePart(generation, part, compile);
    const bytes = Buffer.byteLength(JSON.stringify(result));
    if (bytes > remaining) {
      parts.push({
        part,
        status: "failed",
        diagnostic: "browser compile reply exceeds the sidecar frame limit",
      });
    } else {
      remaining -= bytes;
      parts.push(result);
    }
  }
  return { parts };
}

async function compilePart(
  generation: Generation,
  part: number,
  compile: typeof build,
): Promise<LivePartResult> {
  const { params, definitions } = generation;
  if (
    !Number.isSafeInteger(part) ||
    part < 0 ||
    part >= (params.parts?.length || 1)
  )
    return { part, status: "failed", diagnostic: "unknown catalogue part" };
  if (params.vite)
    return {
      part,
      status: "unsupported",
      diagnostic: "browser compile does not support Vite",
    };
  if (params.storiesFiles.some((file) => partOfFile(params, file) === part))
    return {
      part,
      status: "unsupported",
      diagnostic: "browser compile does not support Storybook",
    };
  if (!definitions || !generation.bindings)
    return {
      part,
      status: "failed",
      diagnostic: "browser compile requires described definitions and bindings",
    };
  const handles = [...definitions.screens, ...definitions.components]
    .map(({ handle }) => handle)
    .filter(
      (handle) =>
        Object.hasOwn(generation.bindings ?? {}, handle) &&
        partOfFile(params, splitHandle(handle)[0]) === part,
    );
  if (!handles.length)
    return {
      part,
      status: "compiled",
      files: [],
      modules: {},
      unavailable: {},
    };

  const inputs: BundleInputs = {
    edits: new Map(),
    files: new Map(),
    copies: new BaseCopies(),
    cssModules: new Set(),
    virtualOrigins: new Map(),
  };
  let paths: ModulePaths | undefined;
  try {
    await consumerDirectory(params);
    const sources = (paths = await ModulePaths.create(params));
    function build(
      resolution: Resolution,
      entries = handles,
      nodeImports: "record" | "reject" = "record",
    ) {
      const native = resolution.mode === "native";
      return compile({
        ...consumerOptions(params, "browser"),
        format: "esm",
        target: "es2022",
        minify: true,
        splitting: true,
        define: {
          "process.env.NODE_ENV":
            JSON.stringify(process.env.NODE_ENV) ?? "undefined",
        },
        legalComments: "eof",
        sourcemap: false,
        entryNames: "view-[hash]",
        chunkNames: "chunk-[hash]",
        outdir: path.resolve(params.sourceRoot, ".context/sidecar-live-output"),
        entryPoints: entries.map((_, index) => liveEntry(index)),
        logOverride: nativeLogOverride,
        plugins: [
          moduleFiles(inputs, undefined, params.moduleResolution.aliases),
          ...consumerPlugins(params, inputs, undefined, sources, {
            resolution,
            ...(native && { resolveFilters: [nativeResolveFilter] }),
            browser: liveModules(
              generation,
              sources,
              entries,
              params.parts?.[part]?.renderer,
              nodeImports,
            ),
          }),
        ],
      });
    }
    const native = await build({ mode: "native" }).catch(() => undefined);
    const plan =
      native &&
      (await planNative(native.metafile, sources, true).catch(() => undefined));
    const external =
      native &&
      Object.values(native.metafile.inputs).some(({ imports }) =>
        imports.some(({ external }) => external),
      );
    const graph =
      native && plan?.exact && !external
        ? native
        : await build(
            plan
              ? { mode: "planned", plan: new PlanLookup(plan.plan) }
              : { mode: "full" },
          );
    for (const file of Object.keys(graph.metafile.inputs))
      if (path.isAbsolute(file)) paths.name(file);
    const unavailable = unavailableViews(graph, handles, params.sourceRoot, {
      sources,
      origins: inputs.virtualOrigins,
      edits: inputs.edits,
      reads: inputs.files,
    });
    const selected = handles.filter((handle) => !unavailable.has(handle));
    if (!selected.length)
      return {
        part,
        status: "compiled",
        files: [],
        modules: {},
        unavailable: Object.fromEntries(unavailable),
      };
    const result = unavailable.size
      ? await build({ mode: "full" }, selected, "reject")
      : graph;
    if (result !== graph)
      for (const file of Object.keys(result.metafile.inputs))
        if (path.isAbsolute(file)) paths.name(file);
    const modules = new Map<string, string>();
    const entries = new Map(
      selected.map((handle, index) => [liveEntry(index), handle]),
    );
    for (const [file, output] of Object.entries(result.metafile.outputs)) {
      if (output.imports.some(({ external }) => external))
        throw new Error("browser compile has an external module");
      const handle = output.entryPoint && entries.get(output.entryPoint);
      if (handle) modules.set(handle, path.basename(file));
    }
    if (modules.size !== selected.length)
      throw new Error(
        "browser compile did not produce a module for each definition",
      );
    return {
      part,
      status: "compiled",
      files: result.outputFiles.map((file) => ({
        name: path.basename(file.path),
        text: file.text,
      })),
      modules: Object.fromEntries(modules),
      unavailable: Object.fromEntries(unavailable),
    };
  } catch (error) {
    return {
      part,
      status: "failed",
      diagnostic: bundleDetail(error, params.sourceRoot, {
        ...(paths && { sources: paths }),
        origins: inputs.virtualOrigins,
        edits: inputs.edits,
        reads: inputs.files,
      }),
    };
  }
}
