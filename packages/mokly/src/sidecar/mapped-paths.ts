import path from "node:path";

import type { PathSettings } from "./config-inputs.js";
import { substituteTarget, substitution } from "./path-pattern.js";

/** Selected configured targets precede the unchanged package lookup. */
export function* mappedCandidates(
  config: PathSettings,
  name: string,
): Generator<string> {
  let mapped = false;
  for (const candidate of mappedPaths(config, name, "selected")) {
    mapped = true;
    yield candidate;
  }
  if (path.isAbsolute(name)) {
    if (mapped) yield name;
  } else if (config.baseUrl) yield path.resolve(config.baseUrl, name);
}

/** Capture keeps all matches; native resolution selects one exact or most-specific key. */
export function* mappedPaths(
  config: PathSettings,
  name: string,
  mode: "all" | "selected",
): Generator<string> {
  if (!config.paths) return;
  const base = config.baseUrl ?? config.paths.directory;
  for (const target of writtenPaths(config, name, mode))
    yield path.resolve(base, target);
}

/**
 * The targets that esbuild uses of the most-specific key. It ignores a
 * declaration file and, without a `baseUrl`, a target that is written like a
 * package. It cleans a relative target, but uses an absolute one as written,
 * so a target gives `undefined` when the two forms differ.
 */
export function* usedPaths(
  config: PathSettings,
  name: string,
): Generator<string | undefined> {
  if (!config.paths) return;
  const base = config.baseUrl ?? config.paths.directory;
  for (const target of writtenPaths(config, name, "selected")) {
    if (/\.d\.ts$/i.test(target)) continue;
    if (path.isAbsolute(target)) yield cleanPath(target);
    else if (
      config.baseUrl !== undefined ||
      /^(?:\.{1,2}$|\.{0,2}[\\/])/.test(target)
    )
      yield path.resolve(base, target);
  }
}

/** An absolute path without a dot segment or a trailing slash, else `undefined`. */
export function cleanPath(file: string): string | undefined {
  const clean = path.resolve(file);
  return clean === file.replaceAll("/", path.sep) ? clean : undefined;
}

function* writtenPaths(
  config: PathSettings,
  name: string,
  mode: "all" | "selected",
): Generator<string> {
  if (!config.paths) return;
  let entries = Object.entries(config.paths.targets);
  if (mode === "selected") {
    const exact = entries.find(([pattern]) => pattern === name);
    let selected = exact;
    if (!exact)
      for (const entry of entries) {
        const [pattern] = entry;
        if (substitution(pattern, name) === undefined) continue;
        const star = pattern.indexOf("*");
        const previousStar = selected?.[0].indexOf("*") ?? -1;
        if (
          !selected ||
          star > previousStar ||
          (star === previousStar && pattern.length > selected[0].length)
        )
          selected = entry;
      }
    entries = selected ? [selected] : [];
  }
  for (const [pattern, targets] of entries) {
    for (const target of targets) {
      const filled = substituteTarget(pattern, target, name, "first");
      if (filled !== undefined) yield filled;
    }
  }
}
