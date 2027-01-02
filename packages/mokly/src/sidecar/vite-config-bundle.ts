import { randomBytes } from "node:crypto";
import { createRequire, isBuiltin, Module } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";
import type { OnResolveArgs } from "esbuild";

import { detail } from "./errors.js";
import { bareSpecifier } from "./specifier.js";
import { context } from "./vite-config-context.js";
import { bundleSources, viteConfigError } from "./vite-config-errors.js";
import { hookImport, hookedImports } from "./vite-config-hook-imports.js";
import { viteConfigSource } from "./vite-config-source.js";
import { externalType } from "./vite-external.js";
import { ConfigImportProbes, pathImport } from "./vite-import-probes.js";
import { observeSelections } from "./vite-late-loads.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import type { loadVite } from "./vite-peers.js";
import type { ViteLookup } from "./vite-resolution.js";
import type { SetupRecord } from "./vite-setup-record.js";

class ConfigModule extends Module {
  declare _compile: (code: string, file: string) => void;
}

/** The file of a package that a CommonJS config requires, or nothing when Node finds none. */
function requiredPackage(
  lookup: ViteLookup,
  { path: source, importer }: OnResolveArgs,
): string | undefined {
  try {
    return fileURLToPath(
      lookup.syncTarget(
        source,
        importer,
        (source, parent) =>
          pathToFileURL(createRequire(parent).resolve(source)).href,
      ),
    );
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
  }
}

export async function bundleViteConfig(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
  directory: string,
  file: string,
  lookup: ViteLookup,
  record: SetupRecord,
  options: {
    optional?: boolean;
    rewriteEntry?: (source: string) => string;
  } = {},
) {
  const config = await vite.resolveConfig(
    {
      configFile: false,
      envDir: false,
      css: { postcss: {} },
      root: directory,
      logLevel: "silent",
      cacheDir: directory,
      environments: {
        inline: {
          consumer: "server",
          resolve: {
            external: true,
            mainFields: [],
            conditions: ["node", "module-sync"],
          },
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
  // The check after the load finds an edit between this record and the format read.
  record.folderSettings(path.dirname(file));
  const format = (await externalType(file)) === "module" ? "esm" : "cjs";
  const runtime = new URL("./vite-config-context.js", import.meta.url).href;
  const optionalApi = fileURLToPath(new URL("../vite.js", import.meta.url));
  const probes = new ConfigImportProbes(record, lookup.paths);
  let compiled;
  try {
    compiled = await build({
      absWorkingDir: directory,
      // Vite's diagnostic formatter maps absolute locations to logical names.
      absPaths: ["log"],
      entryPoints: [file],
      outfile: "mokly-vite-config.js",
      bundle: true,
      write: false,
      splitting: false,
      platform: "node",
      format,
      mainFields: ["main"],
      conditions: ["node"],
      sourcemap: "external",
      logLevel: "silent",
      keepNames: true,
      plugins: [
        {
          name: "mokly-vite-config",
          setup(builder) {
            builder.onResolve({ filter: /^mokly:postcss-context$/ }, () => ({
              path: runtime,
              external: true,
            }));
            if (options.optional)
              builder.onResolve({ filter: /^@mokly\/mokly\/vite$/ }, () => ({
                path: optionalApi,
                namespace: "mokly-vite-api",
              }));
            builder.onLoad(
              { filter: /.*/, namespace: "mokly-vite-api" },
              (args) => viteConfigSource(args.path, undefined, format),
            );
            const resolve = async (args: OnResolveArgs) => {
              if (args.kind === "entry-point" || args.pluginData === "resolved")
                return;
              if (isBuiltin(args.path))
                return { path: args.path, external: true };
              if (pathImport(args.path))
                probes.relative(args.path, args.resolveDir);
              if (args.path.startsWith("#"))
                probes.packageImport(
                  args.path,
                  args.resolveDir,
                  args.kind.startsWith("require") ? "require" : "import",
                );
              const required =
                format === "cjs" &&
                args.kind !== "dynamic-import" &&
                bareSpecifier(args.path);
              const native = required
                ? requiredPackage(lookup, args)
                : undefined;
              if (required && !native) return hookImport(args, format, lookup);
              const found = native
                ? null
                : await lookup.nodeEntry(args.path, args.importer);
              if (!native && !found && bareSpecifier(args.path))
                probes.mapped(args.path, args.resolveDir);
              const resolved =
                native ??
                found?.resolved.id ??
                (
                  await builder.resolve(args.path, {
                    importer: args.importer,
                    resolveDir: args.resolveDir,
                    kind: args.kind,
                    pluginData: "resolved",
                  })
                ).path;
              if (!resolved) return hookImport(args, format, lookup);
              const target = await lookup.resolveFile(resolved, args.path);
              return target.endsWith(".json") ||
                lookup.paths.repositoryOwned(target)
                ? { path: target }
                : { path: pathToFileURL(target).href, external: true };
            };
            builder.onResolve({ filter: /.*/ }, (args) =>
              resolve(args).catch((error: unknown) => ({
                errors: [{ text: detail(error) }],
              })),
            );
            builder.onLoad({ filter: /.*/, namespace: "file" }, (args) =>
              viteConfigSource(
                args.path,
                record,
                format,
                args.path === file ? options.rewriteEntry : undefined,
              ),
            );
          },
        },
      ],
    });
  } catch (error) {
    throw viteConfigError(error, record, file);
  } finally {
    await environment.close();
  }
  const output = compiled.outputFiles!.find((output) =>
    output.path.endsWith(".js"),
  )!;
  const map = compiled.outputFiles!.find((output) =>
    output.path.endsWith(".map"),
  )!;
  const call = `(${JSON.stringify(file)}, ${JSON.stringify(format)})`;
  const prefix =
    format === "esm"
      ? `import { context as __moklyViteContext } from ${JSON.stringify(runtime)}; const require = __moklyViteContext${call}.require;\n`
      : "";
  const code =
    prefix +
    hookedImports(
      output.text.replace(/^#![^\n]*/, ""),
      format,
      prefix
        ? `__moklyViteContext${call}`
        : `require(${JSON.stringify(runtime)}).context${call}`,
    ) +
    `\n//# sourceURL=${pathToFileURL(file).href}\n`;
  // A later error of the config or of its hooks can then name its import.
  record.bundles.set(file, bundleSources(map.text, directory, prefix ? 1 : 0));
  let exported: unknown;
  try {
    // The hooks of another setup can be newer than the observer.
    observeSelections();
    if (format === "esm") {
      const module = await import(
        `data:text/javascript;base64,${Buffer.from(code).toString("base64")}#${randomBytes(16).toString("hex")}`
      );
      exported = module.default;
    } else {
      const module = new ConfigModule(file);
      module.filename = file;
      module.require = context(file, "cjs").require;
      module._compile(code, file);
      const value: unknown = module.exports;
      exported =
        value &&
        typeof value === "object" &&
        "__esModule" in value &&
        value.__esModule &&
        "default" in value
          ? value.default
          : value;
    }
  } catch (error) {
    throw viteConfigError(error, record, file);
  }
  return exported;
}
