import fs from "node:fs";
import path from "node:path";

import { LinkRoutes } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";

/**
 * Record the paths through a symbolic link by which the import `target` of the stylesheet `from`
 * reached `selected`. Vite gives only the real path, and gives a comment no lookup.
 */
export function recordStylesheetLinks(
  { paths, root }: Pick<ViteLookup, "paths" | "root">,
  target: string,
  from: string,
  selected: string,
  options: VitePathOptions,
): void {
  if (!paths.repositoryOwned(from)) return;
  const directory = path.dirname(from);
  const links = new LinkRoutes(paths).of([target], selected, () =>
    stylesheetCandidates(root, target, directory, options),
  );
  for (const link of links) paths.lookups.link(link, selected);
}

/** Record the links of a stylesheet of the public directory, which Vite selects without a lookup. */
export function recordPublicLinks(
  paths: ModulePaths,
  publicDir: string,
  file: string,
): void {
  if (publicDir && inside(publicDir, file)) recordNamedLinks(paths, file);
}

/** Record the links of a stylesheet that an absolute path names. */
export function recordNamedLinks(
  paths: ModulePaths,
  file: string | undefined,
): void {
  if (!file || !fs.existsSync(file)) return;
  const selected = fs.realpathSync.native(file);
  for (const link of new LinkRoutes(paths).of([file], selected, () => [file]))
    paths.lookups.link(link, selected);
}

/** Each file that Vite tries for a stylesheet import, in its order. */
function* stylesheetCandidates(
  root: string,
  target: string,
  directory: string,
  { extensions = [], tryIndex = true, tryPrefix }: VitePathOptions,
): Generator<string> {
  const name = target.replace(/[?#].*$/, "");
  const files = function* (file: string) {
    for (const extension of extensions) yield file + extension;
  };
  // A name that starts with a slash is first a URL below the Vite root.
  const places = path.isAbsolute(name)
    ? [path.join(root, name), path.normalize(name)]
    : [path.resolve(directory, name)];
  for (const place of places) {
    yield place;
    yield* files(place);
    if (tryPrefix) {
      const partial = path.join(
        path.dirname(place),
        tryPrefix + path.basename(place),
      );
      yield partial;
      yield* files(partial);
    }
    if (!tryIndex) continue;
    yield* files(path.join(place, "index"));
    if (tryPrefix) yield* files(path.join(place, `${tryPrefix}index`));
  }
}
