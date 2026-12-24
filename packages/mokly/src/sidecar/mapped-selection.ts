import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import { inside } from "./path-scope.js";

const rewrittenExtensions: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".ts", ".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

/** The TypeScript files that esbuild tries for a JavaScript name, also for a bare `.js`. */
export function rewrittenFiles(base: string): string[] {
  const stem = base.slice(0, base.lastIndexOf("."));
  return (rewrittenExtensions[base.slice(stem.length)] ?? []).map(
    (extension) => stem + extension,
  );
}

export function resolutionExtensions(
  configured: readonly string[],
): readonly string[] {
  return configured.length
    ? configured
    : [".tsx", ".ts", ".jsx", ".js", ".css", ".json"];
}

export function mappedFiles(
  base: string,
  configured: readonly string[],
): string[] {
  return [
    base,
    ...resolutionExtensions(configured).map((extension) => base + extension),
    ...rewrittenFiles(base),
  ];
}

function canonical(file: string): string | undefined {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (!missingFile(error)) throw error;
    return undefined;
  }
}

/** Associate a native selected file with a configured file or folder candidate. */
export function mappedSelection(
  base: string,
  selected: string,
  configuredExtensions: readonly string[],
): "file" | "directory" | "contained" | undefined {
  if (base === selected) return "file";
  const extensions = resolutionExtensions(configuredExtensions);
  const files = mappedFiles(base, configuredExtensions);
  if (files.includes(selected)) return "file";
  const real = canonical(base);
  if (real === selected) return "file";
  if (real && inside(real, selected)) {
    const directIndex =
      path.dirname(selected) === real &&
      extensions.some(
        (extension) => path.basename(selected) === `index${extension}`,
      );
    return directIndex ? "directory" : "contained";
  }
  return files.slice(1).some((file) => canonical(file) === selected)
    ? "file"
    : undefined;
}
