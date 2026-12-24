import path from "node:path";

import type { ImportKind } from "esbuild";

import {
  extensionOrders,
  foldedName,
  folderCandidateOrder,
} from "./folder-candidate-order.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageJson } from "./package-json.js";
import { metadataPath } from "./resolution-inputs.js";

/** One selected module, as one import edge of the compile names it. */
export interface FolderImport {
  name: string;
  kind: ImportKind;
  selected: string;
}

interface PlacedTarget {
  base: string;
  manifest: PackageJson | undefined;
  required: boolean;
  /** The number of paths that esbuild tries before the selected module. */
  earlier: number;
}

/** Certify that the recorded listings still give each selected folder module. */
export class FolderOrder {
  private readonly targets = new Map<string, PlacedTarget>();
  private readonly skipped = new Set<string>();
  private readonly orders;

  constructor(private readonly paths: ModulePaths) {
    this.orders = extensionOrders(paths.settings);
  }

  /** Place the module in a target, or report that the target cannot reach it. */
  place(
    base: string,
    manifest: PackageJson | undefined,
    { selected, kind, name }: FolderImport,
    canonical: (file: string) => string | undefined,
  ): string[] | undefined {
    const required = kind === "require-call";
    const earlier: string[] = [];
    let first: { file: string; earlier: number } | undefined;
    const target = { base, manifest, required };
    for (const file of this.candidates(target)) {
      const real = file === selected ? selected : canonical(file);
      if (real === selected) return this.placed(target, earlier, selected);
      if (real !== undefined) first ??= { file: real, earlier: earlier.length };
      earlier.push(file);
    }
    if (first && this.paths.workspaceSource(first.file, name) === selected)
      return this.placed(target, earlier.slice(0, first.earlier), selected);
    return undefined;
  }

  /** esbuild skips this name, because its pinned link reaches no file. */
  skip(file: string): void {
    this.skipped.add(file);
  }

  /** No listing may hold a file that esbuild tries before a selected module. */
  async matches(
    listings: Readonly<Record<string, readonly string[]>>,
  ): Promise<boolean> {
    const folders = new Map<string, Map<string, number> | undefined>();
    for (const target of this.targets.values()) {
      let position = 0;
      for (const file of this.candidates(target)) {
        if (position++ === target.earlier) break;
        const directory = path.dirname(file);
        if (!folders.has(directory)) {
          const names = listings[await metadataPath(this.paths, directory)];
          folders.set(directory, names && foldedCounts(names));
        }
        const names = folders.get(directory);
        if (!names) return false;
        const listed = names.get(foldedName(path.basename(file))) ?? 0;
        if (listed > (this.skipped.has(file) ? 1 : 0)) return false;
      }
    }
    return true;
  }

  private candidates(target: Omit<PlacedTarget, "earlier">) {
    return folderCandidateOrder(
      target.base,
      target.manifest,
      this.paths.settings.mainFields,
      this.orders,
      target.required,
    );
  }

  private placed(
    target: Omit<PlacedTarget, "earlier">,
    earlier: string[],
    selected: string,
  ): string[] {
    this.targets.set(JSON.stringify([target.base, target.required, selected]), {
      ...target,
      earlier: earlier.length,
    });
    return earlier;
  }
}

function foldedCounts(names: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) {
    const folded = foldedName(name);
    counts.set(folded, (counts.get(folded) ?? 0) + 1);
  }
  return counts;
}
