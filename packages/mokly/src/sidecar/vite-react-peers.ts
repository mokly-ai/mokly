import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { missingFile, skippedMetadata } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { viteExternal } from "./vite-external.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  viteDependencyJsx,
  viteFile,
  viteJsx,
  viteProductionJsx,
} from "./vite-urls.js";

export type VitePeers = Record<string, string | null>;
const reactImport = /^(react|react-dom)(?:\/.*)?$/;

/** Claim React specifiers using the copies selected by the setup. */
export function viteReactImport(
  source: string,
  peers: VitePeers,
  repositoryOwned: boolean,
): string | undefined {
  if (!reactImport.test(source)) return;
  if (source === "react/jsx-dev-runtime")
    return repositoryOwned ? viteJsx : viteDependencyJsx;
  const file = peers[source];
  if (typeof file !== "string") throw missingPeer(source);
  if (source === "react/jsx-runtime" && repositoryOwned)
    return viteProductionJsx;
  return viteExternal(file);
}

/** Resolve every public React entry after the setup selects the package copies. */
export async function captureReactPeers(
  lookup: ViteLookup,
): Promise<VitePeers> {
  const peers: VitePeers = {};
  for (const name of ["react", "react-dom"]) {
    const root = await lookup.nodeEntry(name);
    const file = root && viteFile(root.resolved.id);
    if (!root || !file) {
      peers[name] = null;
      continue;
    }
    peers[name] = lookup.resolveFileSync(file, root.source);
    const selectedManifest = await packageManifest(lookup.paths, file);
    if (selectedManifest === undefined) continue;
    const known =
      name === "react"
        ? ["react/jsx-runtime", "react/jsx-dev-runtime"]
        : ["react-dom/server"];
    if (selectedManifest === null) {
      for (const specifier of [`${name}/package.json`, ...known])
        peers[specifier] = null;
      continue;
    }
    const manifestFile = await lookup.paths.resolve(selectedManifest);
    peers[`${name}/package.json`] = manifestFile;
    const manifest: unknown = JSON.parse(
      await fs.readFile(manifestFile, "utf8"),
    );
    const fields = manifest as { name?: unknown; exports?: unknown } | null;
    const exports = fields?.exports;
    const selectedName = typeof fields?.name === "string" ? fields.name : name;
    const names = new Set([`${name}/package.json`, ...known]);
    if (exports && typeof exports === "object" && !Array.isArray(exports))
      for (const key of Object.keys(exports))
        if (key.startsWith("./")) names.add(name + key.slice(1));
    for (const specifier of names) {
      if (specifier.endsWith("/package.json")) continue;
      if (
        selectedName !== name &&
        (await lookup.aliased(specifier, manifestFile)) === specifier &&
        exports &&
        typeof exports === "object" &&
        Object.hasOwn(exports, `.${specifier.slice(name.length)}`)
      ) {
        try {
          const selected = createRequire(manifestFile).resolve(
            selectedName + specifier.slice(name.length),
          );
          peers[specifier] = lookup.resolveFileSync(selected, specifier);
        } catch (error) {
          if (
            !missingFile(error) &&
            !(
              error instanceof Error &&
              "code" in error &&
              (error.code === "MODULE_NOT_FOUND" ||
                error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED")
            )
          )
            throw error;
          peers[specifier] = null;
        }
        continue;
      }
      const result = await lookup.nodeEntry(specifier, manifestFile);
      const file = result && viteFile(result.resolved.id);
      peers[specifier] =
        result && file ? lookup.resolveFileSync(file, result.source) : null;
    }
  }
  return peers;
}

function missingPeer(name: string): Error {
  return Object.assign(
    new Error(`could not resolve ${name} under the selected dependency policy`),
    { code: "MODULE_NOT_FOUND" },
  );
}

/**
 * The manifest that holds a file. `null` stands for a link that leads back to itself. Node
 * refuses each file of such a package, so no manifest above it stands in.
 */
async function packageManifest(
  paths: ModulePaths,
  file: string,
): Promise<string | null | undefined> {
  let directory = path.dirname(file);
  for (;;) {
    const candidate = path.join(directory, "package.json");
    try {
      await fs.access(candidate);
      return candidate;
    } catch (error) {
      if (!missingFile(error)) {
        if (!skippedMetadata(error)) throw error;
        paths.lookups.file(candidate);
        return null;
      }
    }
    const parent = path.dirname(directory);
    if (directory === parent) return;
    directory = parent;
  }
}
