import fs from "node:fs";
import path from "node:path";

import { LinkRoutes } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { viteStylesheet } from "./vite-css-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/** Gives the path by which Vite reaches a stylesheet, with its links. */
export type StylesheetWay = (
  source: string,
  importer: string,
) => Promise<string | undefined>;

interface StylesheetImport {
  /** The name in the stylesheet. */
  source: string;
  /** The name after the alias rules. */
  target: string;
  from: string;
  selected: string;
}

/**
 * Record the paths through a symbolic link by which an import reached `selected`. Vite gives only
 * the real path. The way with the links also covers a name that a `package.json` maps. Tailwind
 * looks up a file with another suffix, and then reads another file.
 */
export async function recordStylesheetLinks(
  { paths, root }: Pick<ViteLookup, "paths" | "root">,
  { source, target, from, selected }: StylesheetImport,
  way: StylesheetWay,
  options: VitePathOptions,
): Promise<void> {
  if (!paths.repositoryOwned(from) || !viteStylesheet(selected)) return;
  if (onlyCommented(from, source)) return;
  const directory = path.dirname(from);
  const named = await way(source, from).catch(() => undefined);
  const file = named && viteFile(named);
  const links = new LinkRoutes(paths).of([target], selected, () => [
    ...(file ? [path.normalize(file)] : []),
    ...stylesheetCandidates(root, target, directory, options),
  ]);
  for (const link of links) paths.lookups.link(link, selected);
}

/**
 * Whether only comments of a Sass or Less file have the import. Vite also looks up the CSS
 * imports in the comments of a file that another file loads.
 */
function onlyCommented(file: string, source: string): boolean {
  if (!/\.(?:scss|sass|less)$/i.test(file)) return false;
  const text = fs.readFileSync(file, "utf8");
  const code = text.replace(/\/\*[^]*?\*\/|\/\/.*/g, "");
  return text.includes(source) && !code.includes(source);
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
  if (!file || !viteStylesheet(file) || !fs.existsSync(file)) return;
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
