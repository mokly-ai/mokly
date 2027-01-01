import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import type { Plugin, ResolvedConfig } from "vite";

import { OutsideRootsError } from "./module-path-errors.js";
import { recordLookups } from "./resolution-lookups.js";
import {
  viteCssModule,
  viteCssPath,
  viteStylesheet,
  viteStylesheetValue,
} from "./vite-css-paths.js";
import type { ViteCssTransform } from "./vite-css-transform.js";
import { recordVitePublicFile } from "./vite-lookup-paths.js";
import type { VitePluginReports } from "./vite-plugin-inputs.js";
import { vitePackageResolver } from "./vite-plugin-lookup.js";
import type { ViteInputs } from "./vite-plugin.js";
import { reportPublicImports } from "./vite-public-imports.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  recordNamedLinks,
  recordPublicLinks,
} from "./vite-stylesheet-links.js";
import { resolveViteStylesheet } from "./vite-stylesheet-lookup.js";
import { viteFile, viteModuleSuffix } from "./vite-urls.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;

export function configureViteCss(
  config: ResolvedConfig,
  lookup: ViteLookup,
  css: ViteCssTransform,
): void {
  const modules = config.css.modules;
  if (modules !== false) {
    config.css.modules = {
      ...modules,
      generateScopedName(name, file) {
        const logical = lookup.paths.name(viteFile(file) ?? file);
        const hash = createHash("sha256").update(logical).digest("hex");
        return `mokly_${hash.slice(0, 12)}_${name}`;
      },
    };
  }
  if (config.css.transformer === "lightningcss") {
    css.nativeCallbacks = true;
    const options = config.css.lightningcss;
    const modules = options?.cssModules;
    config.css.lightningcss = {
      ...options,
      cssModules:
        modules === false
          ? false
          : {
              ...(typeof modules === "object" ? modules : {}),
              pattern: "mokly_[hash]_[local]",
            },
    };
  }
  const setupPaths = lookup.paths;
  const createResolver = config.createResolver.bind(config);
  const resolver: ResolvedConfig["createResolver"] = (options, ...rest) => {
    const original = createResolver(options, ...rest);
    if (!options?.preferRelative) return vitePackageResolver(lookup, original);
    if (options.tryIndex === false && options.extensions?.length === 0)
      return async (source, importer, aliasOnly, ...rest) => {
        const { active, current } = css;
        if (current && current === active)
          return current.urls.resolve(source, importer);
        const resolved = await original(source, importer, aliasOnly, ...rest);
        const file = resolved && viteFile(resolved);
        if (!file || !current) return resolved;
        return current.urls.locate(
          await lookup.paths.resolve(file),
          viteModuleSuffix(resolved),
        );
      };
    if (!options.mainFields?.includes("style")) return original;
    const packages = createResolver(
      { ...options, preferRelative: false },
      ...rest,
    );
    const way = createResolver({ ...options, preserveSymlinks: true });
    // Vite's Sass and Less lookups never read the public directory.
    const plain = options.extensions?.join() === ".css";
    return async (source, importer, aliasOnly, ...rest) => {
      if (aliasOnly) {
        const named = await original(source, importer, aliasOnly, ...rest);
        // Tailwind reads the file that an alias names without a further lookup.
        if (named) recordNamedLinks(lookup.paths, viteFile(named));
        return named;
      }
      const file = source.startsWith("file:") ? fileURLToPath(source) : source;
      const resolve = () =>
        resolveViteStylesheet(
          lookup,
          file,
          importer,
          (target, from) => original(target, from, aliasOnly, ...rest),
          (target, from) => packages(target, from, aliasOnly, ...rest),
          way,
          options,
        );
      const { current } = css;
      // The hook of a plugin, such as Tailwind's, reports its own files. It can
      // read a file outside the roots, which is then no input. It also gets a
      // path without a file back from Vite, and then looks further itself.
      if (!current) {
        const chosen = await original(source, importer, aliasOnly, ...rest);
        if (!importer) return chosen;
        return resolve().catch((error: unknown) => {
          const missing = chosen && viteFile(chosen);
          if (
            error instanceof OutsideRootsError ||
            (missing && !existsSync(missing))
          )
            return chosen;
          throw error;
        });
      }
      const resolved = await recordLookups(current.lookups, () => {
        // Vite lists the public files once, so a kept setup misses a new one.
        if (
          plain &&
          recordVitePublicFile(lookup, source, config.publicDir) &&
          lookup.paths !== setupPaths
        )
          css.stalePublicFiles = true;
        return resolve();
      });
      if (resolved) await current.read(resolved, importer);
      return resolved;
    };
  };
  Object.assign(config, { createResolver: resolver });
}

/** Share the native CSS module cache between inline CSS and its JS exports. */
export function hookViteCss(
  plugins: Plugin[],
  css: ViteCssTransform,
  reports: VitePluginReports,
  input: () => ViteInputs,
): void {
  hook(plugins, "vite:css", reportPublicImports);
  hook(
    plugins,
    "vite:css",
    (transform) =>
      async function (code, id, ...rest) {
        const active = css.forId(id);
        const value = !active && viteStylesheetValue(id);
        if (!active && !value)
          return css.exclusive(undefined, async () =>
            transform.call(this, code, id, ...rest),
          );
        const file = viteFile(id)!;
        // The lightningcss transformer hashes this id into each scoped name.
        const compileId = viteCssModule(file) ? viteCssPath(file) : id;
        const watch = this.addWatchFile;
        const config = this.environment.getTopLevelConfig();
        const lookups = reports.transformLookups(this.environment, id);
        const linked = (file: string) =>
          recordLookups(lookups, () =>
            recordPublicLinks(input().lookup, config.publicDir, file),
          );
        if (!active)
          return css.runValue(
            id,
            config,
            input(),
            lookups,
            async ({ urls, reported }) => {
              this.addWatchFile = (file, ...rest) => {
                if (urls.owns(file)) return;
                linked(file);
                if (viteStylesheet(file)) reported.add(path.normalize(file));
                watch.call(this, file, ...rest);
              };
              try {
                return restored(
                  await transform.call(this, code, compileId, ...rest),
                  (css) => urls.restoreValue(css),
                );
              } finally {
                this.addWatchFile = watch;
              }
            },
          );
        const logger = this.environment.logger;
        const warn = logger.warn;
        let droppedImport: string | undefined;
        logger.warn = (message, ...rest) => {
          const warning = droppedImportWarning(message);
          if (warning) droppedImport ??= warning;
          else warn.call(logger, message, ...rest);
        };
        this.addWatchFile = (file, ...rest) => {
          if (active.urls.owns(file)) return;
          linked(file);
          watch.call(this, file, ...rest);
        };
        try {
          const result = await css.exclusive(active, () =>
            active.urls.preserve(async () =>
              transform.call(this, code, compileId, ...rest),
            ),
          );
          if (droppedImport) this.error(droppedImport);
          return restored(result, (css) => active.urls.restore(css));
        } finally {
          logger.warn = warn;
          this.addWatchFile = watch;
        }
      },
  );
  hook(
    plugins,
    "vite:css-post",
    (transform) =>
      async function (code, id, ...rest) {
        const active = css.forId(id);
        if (active && viteCssModule(active.file)) {
          const result = await transform.call(this, code, active.file, ...rest);
          const exports = typeof result === "string" ? result : result?.code;
          if (exports)
            active.bindings = await nativeBindings(exports.toString());
        }
        return transform.call(this, code, id, ...rest);
      },
  );
}

function restored(
  result: Awaited<ReturnType<Transform>>,
  restore: (css: string) => string,
): Awaited<ReturnType<Transform>> {
  if (typeof result === "string") return restore(result);
  if (result?.code === undefined) return result;
  return { ...result, code: restore(result.code.toString()) };
}

function droppedImportWarning(message: string): string | undefined {
  const line = stripVTControlCharacters(message).split("\n", 1)[0];
  const prefix = "[vite:css][postcss] ";
  if (
    line?.startsWith(
      `${prefix}@import statements must precede all other statements`,
    )
  )
    return line.slice(prefix.length);
}

function hook(
  plugins: Plugin[],
  name: string,
  wrap: (transform: Transform) => Transform,
): void {
  const plugin = plugins.find((plugin) => plugin.name === name);
  const transform = plugin?.transform;
  if (!plugin || !transform) return;
  plugin.transform =
    typeof transform === "function"
      ? wrap(transform)
      : { ...transform, handler: wrap(transform.handler) };
}

async function nativeBindings(code: string) {
  const module: Record<string, unknown> = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
  const { default: map, ...named } = module;
  return {
    classMap: map && typeof map === "object" ? stringBindings(map) : {},
    namedExports: stringBindings(named),
  };
}

function stringBindings(bindings: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(bindings).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
