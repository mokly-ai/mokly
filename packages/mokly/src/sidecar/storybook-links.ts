import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { missingFile } from "./file-digests.js";
import { inside, logical } from "./path-scope.js";

export type StorybookLinks = NonNullable<ViteRecipe["storybookLinks"]>;

const unreadable = Symbol("unreadable");
type LinkTarget = string | null | undefined | typeof unreadable;

/** The operating systems stop at a similar count. */
const LINK_LIMIT = 40;

/**
 * The links inside the source root that each of the `folders` passes before it
 * reaches its directory, with their written targets. A folder that reaches
 * nothing gives its first missing path, with `null`. An entry that Mokly cannot
 * read ends the list.
 */
export async function storybookLinks(
  root: string,
  folders: Iterable<string>,
): Promise<StorybookLinks> {
  const links = new Map<string, Record<string, string | null>>();
  for (const folder of folders) {
    const passed = await follow(root, folder);
    if (passed.size) links.set(folder, Object.fromEntries(passed));
  }
  return Object.fromEntries(links);
}

async function follow(
  root: string,
  folder: string,
): Promise<Map<string, string | null>> {
  const passed = new Map<string, string | null>();
  // `location` holds no link, so its parent is the native parent.
  let location = root;
  const pending = steps(folder);
  let followed = 0;
  for (;;) {
    const step = pending.shift();
    if (step === undefined) break;
    const next = path.join(location, step);
    const target = await linkTarget(next);
    if (target === unreadable) break;
    if (target === undefined) {
      location = next;
      continue;
    }
    // A link can write the source root in another letter case or in a short form.
    const parent = await fs.realpath(location).catch(() => location);
    const entry = path.join(parent, step);
    if (inside(root, entry)) passed.set(logical(root, entry), target);
    if (target === null || followed === LINK_LIMIT) break;
    followed += 1;
    const { root: start } = path.parse(target);
    if (start) location = path.resolve(location, start);
    pending.unshift(...steps(target.slice(start.length)));
  }
  return passed;
}

function steps(file: string): string[] {
  return file.split(path.sep === "\\" ? /[\\/]/ : "/").filter(Boolean);
}

/** The written target of a link, `null` for no entry, or `undefined` for another entry. */
async function linkTarget(file: string): Promise<LinkTarget> {
  try {
    if (!(await fs.lstat(file)).isSymbolicLink()) return undefined;
    return await fs.readlink(file);
  } catch (error) {
    return missingFile(error) ? null : unreadable;
  }
}

/** Whether the Storybook folders of a recipe still pass the recorded links. */
export async function storybookLinksCurrent(
  root: string,
  recipe: ViteRecipe | undefined,
): Promise<boolean> {
  const links = await storybookLinks(
    root,
    Object.keys(recipe?.storybookSetups ?? {}),
  );
  return isDeepStrictEqual(links, recipe?.storybookLinks ?? {});
}
