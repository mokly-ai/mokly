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
 * reaches its directory, with their written targets. A folder that reaches no
 * directory gives, with `null`, the first path on its way that must become a
 * directory: nothing is there, or a file. An entry that Mokly cannot read ends
 * the list.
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
  const pending = linkSteps(folder);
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
    pending.unshift(...linkSteps(target.slice(start.length)));
  }
  return passed;
}

/**
 * The names that a target passes, in order. Windows takes a name and the `..`
 * after it out of a target before it follows the link, so nothing has to exist
 * there.
 */
export function linkSteps(
  target: string,
  { normalize, sep }: Pick<typeof path, "normalize" | "sep"> = path,
): string[] {
  const way = sep === "\\" ? normalize(target).replaceAll("\\", "/") : target;
  return way.split("/").filter(Boolean);
}

/** The written target of a link, `undefined` for a directory, or `null` for a file or no entry. */
async function linkTarget(file: string): Promise<LinkTarget> {
  try {
    const entry = await fs.lstat(file);
    if (entry.isSymbolicLink()) return await fs.readlink(file);
    return entry.isDirectory() ? undefined : null;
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
