import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AcceptedPlugin } from "postcss";
import type { InlineConfig } from "vite";

import { missingFile } from "./file-digests.js";
import { isRecord } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { bundleViteConfig } from "./vite-config-bundle.js";
import type { loadVite } from "./vite-peers.js";
import { postcssCandidates } from "./vite-postcss-lookup.js";
import type { ViteLookup } from "./vite-resolution.js";
import { candidateLocation } from "./vite-setup-input.js";
import type { ConfigReads } from "./vite-setup-input.js";

type Vite = Awaited<ReturnType<typeof loadVite>>["api"];
export type InlinePostcss = Exclude<
  NonNullable<NonNullable<InlineConfig["css"]>["postcss"]>,
  string
>;

const tailwind = "@tailwindcss/postcss";
const originalPlugins = 'plugins: ["@tailwindcss/postcss"]';
const repairedPlugins = 'plugins: { "@tailwindcss/postcss": {} }';

/** Apply the Next.js preset's literal repair to the selected PostCSS file. */
export async function repairNextPostcss(
  vite: Vite,
  { css, root }: InlineConfig,
  lookup: ViteLookup,
  reads: ConfigReads,
): Promise<InlinePostcss | undefined> {
  if (!root || css?.transformer === "lightningcss" || isRecord(css?.postcss))
    return;
  const directory = path.resolve(
    typeof css?.postcss === "string" ? css.postcss : root,
  );
  const candidates = postcssCandidates(
    directory,
    path.resolve(vite.searchForWorkspaceRoot(root)),
  );
  const observed = new Map<string, string | null>();
  const file = await repairCandidate(candidates, lookup.paths, observed);
  if (!file) return;

  const context = { cwd: process.cwd(), env: process.env.NODE_ENV };
  const read = async (rewriteEntry?: (source: string) => string) => {
    const { exported } = await bundleViteConfig(
      vite,
      path.dirname(file),
      file,
      lookup,
      (name, digest) => reads.record(name, digest),
      rewriteEntry ? { rewriteEntry } : {},
    );
    const value: unknown =
      typeof exported === "function" ? exported(context) : exported;
    return value;
  };

  const original = await read();
  if (
    !isRecord(original) ||
    !Array.isArray(original.plugins) ||
    !original.plugins.includes(tailwind)
  )
    return;
  const repaired = await read((source) =>
    source.replace(originalPlugins, repairedPlugins),
  );
  if (!isRecord(repaired) || !isRecord(repaired.plugins)) return;

  for (const [name, digest] of observed) reads.record(name, digest);
  const { plugins, ...options } = repaired;
  const load = async (name: string): Promise<unknown> => {
    const url = lookup.sync(
      name,
      file,
      (specifier, parent) =>
        pathToFileURL(createRequire(parent).resolve(specifier)).href,
    );
    return (await import(url)).default;
  };
  for (const key of ["parser", "syntax", "stringifier"]) {
    const name = options[key];
    if (typeof name === "string") options[key] = await load(name);
  }
  const loaded = [];
  for (const [name, settings] of Object.entries(plugins)) {
    if (settings === false) continue;
    let plugin = await load(name);
    if (settings != null && Object.keys(Object(settings)).length) {
      if (typeof plugin !== "function")
        throw new TypeError(`PostCSS plugin ${name} cannot take options`);
      plugin = await plugin(settings);
    }
    if (!acceptedPlugin(plugin))
      throw new Error(`Invalid PostCSS plugin ${name}`);
    loaded.push(plugin);
  }
  return { ...options, plugins: loaded };
}

async function repairCandidate(
  candidates: Iterable<string>,
  paths: ModulePaths,
  observed: Map<string, string | null>,
): Promise<string | undefined> {
  for (const candidate of candidates) {
    try {
      const file = candidateLocation(candidate);
      if (!inside(paths.sourceRoot, file) && !paths.dependencyDirectory(file))
        continue;
      if (!(await fs.stat(file)).isFile()) return;
      const bytes = await fs.readFile(file);
      observed.set(candidate, createHash("sha256").update(bytes).digest("hex"));
      const source = bytes.toString("utf8");
      if (path.basename(candidate) === "package.json") {
        const manifest: unknown = JSON.parse(source);
        if (isRecord(manifest) && manifest.postcss != null) return;
        continue;
      }
      if (!source.trim()) continue;
      return /\.[cm]?[jt]s$/.test(file) && source.includes(originalPlugins)
        ? file
        : undefined;
    } catch (error) {
      if (!missingFile(error)) return;
      observed.set(candidate, null);
    }
  }
}

function acceptedPlugin(value: unknown): value is AcceptedPlugin {
  return (
    typeof value === "function" ||
    (isRecord(value) &&
      (typeof value.postcssPlugin === "string" || Array.isArray(value.plugins)))
  );
}
