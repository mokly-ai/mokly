import fs from "node:fs";
import path from "node:path";

import type { ImportKind } from "esbuild";

import { missingFile } from "./file-digests.js";
import {
  extensionOrders,
  foldedName,
  folderCandidateOrder,
} from "./folder-candidate-order.js";
import type { CandidateTarget } from "./folder-candidate-order.js";
import type { FolderTarget } from "./folder-candidates.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageJson } from "./package-json.js";
import { skippedLink } from "./physical-input-reader.js";

interface PlacedTarget extends CandidateTarget {
  selected: string;
  /** The number of paths that esbuild tries before the selected module. */
  earlier: number;
}

/** Certify that the recorded listings still give each selected folder module. */
export class FolderOrder {
  private readonly targets = new Map<string, PlacedTarget>();
  private readonly orders;

  constructor(private readonly paths: ModulePaths) {
    this.orders = extensionOrders(paths.settings);
  }

  /** Place the module in a target, or report that the target cannot reach it. */
  place(
    { base, exact }: FolderTarget,
    manifest: PackageJson | undefined,
    kind: ImportKind,
    selected: string,
    canonical: (file: string) => string | undefined,
  ): boolean {
    const target = { base, exact, manifest, kind };
    let position = 0;
    let first: { file: string; earlier: number } | undefined;
    for (const file of this.candidates(target)) {
      const real = file === selected ? selected : canonical(file);
      if (real === selected) return this.placed(target, selected, position);
      if (real !== undefined) first ??= { file: real, earlier: position };
      position++;
    }
    return (
      first !== undefined &&
      this.paths.workspace.remapped.get(first.file) === selected &&
      this.placed(target, selected, first.earlier)
    );
  }

  /**
   * Find the links that esbuild skips before the selected modules. Any other
   * earlier name in the recorded listings gives no result, because esbuild can
   * now select it.
   */
  skippedLinks(
    listing: (directory: string) => readonly string[] | undefined,
  ): Set<string> | undefined {
    const links = new Set<string>();
    const folders = new Map<string, Map<string, string[]> | undefined>();
    for (const target of this.targets.values()) {
      let position = 0;
      for (const file of this.candidates(target)) {
        if (position++ === target.earlier) break;
        const directory = path.dirname(file);
        if (!folders.has(directory)) {
          const names = listing(directory);
          folders.set(directory, names && foldedNames(names));
        }
        const folder = folders.get(directory);
        if (!folder) return undefined;
        const listed = (folder.get(foldedName(path.basename(file))) ?? []).map(
          (name) => path.join(directory, name),
        );
        if (listed.some((entry) => reaches(entry, target.selected))) break;
        if (listed.length && target.exact) return undefined;
        for (const entry of listed) {
          if (!skippedLink(entry)) return undefined;
          links.add(entry);
        }
      }
    }
    return links;
  }

  private candidates(target: CandidateTarget) {
    return folderCandidateOrder(
      target,
      this.paths.settings.mainFields,
      this.orders,
    );
  }

  private placed(
    target: CandidateTarget,
    selected: string,
    earlier: number,
  ): true {
    const { base, exact, kind } = target;
    this.targets.set(JSON.stringify([base, exact, kind, selected]), {
      ...target,
      selected,
      earlier,
    });
    return true;
  }
}

function foldedNames(names: readonly string[]): Map<string, string[]> {
  const folder = new Map<string, string[]>();
  for (const name of names) {
    const folded = foldedName(name);
    const same = folder.get(folded);
    if (same) same.push(name);
    else folder.set(folded, [name]);
  }
  return folder;
}

function reaches(file: string, selected: string): boolean {
  try {
    return fs.realpathSync.native(file) === selected;
  } catch (error) {
    if (!missingFile(error)) throw error;
    return false;
  }
}
