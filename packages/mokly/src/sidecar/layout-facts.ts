import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { regularFile } from "./pnp-files.js";

/** What one path gave to a layout lookup. A path that cannot be read gives `undefined`. */
export type LayoutFact =
  | { kind: "link"; file: string; real: string | undefined }
  /** The digest, or `null` for a path without a file, such as a folder. */
  | { kind: "content"; file: string; digest: string | null | undefined }
  | { kind: "presence"; file: string; present: boolean };

/** Every fact that decided the layout of one workspace package. */
export class LayoutFacts {
  readonly entries = new Map<string, LayoutFact>();

  link(file: string, real: string | undefined): void {
    this.add({ kind: "link", file, real });
  }

  /** The target of a path and the target of its folder decide whether a side can use it. */
  reached(file: string, real: string | undefined): void {
    this.link(file, real);
    if (real === file) return;
    const folder = path.dirname(file);
    this.link(folder, realPath(folder));
  }

  content(file: string, digest: string | null | undefined): void {
    this.add({ kind: "content", file, digest });
  }

  presence(file: string, present: boolean): void {
    this.add({ kind: "presence", file, present });
  }

  /** The configuration files that the lookup tried. */
  *configurations(): Iterable<string> {
    for (const fact of this.entries.values())
      if (fact.kind === "content") yield fact.file;
  }

  private add(fact: LayoutFact): void {
    this.entries.set(JSON.stringify(fact), fact);
  }
}

/** Whether a new lookup finds the same fact. */
export function layoutFactCurrent(fact: LayoutFact): boolean {
  switch (fact.kind) {
    case "link":
      return realPath(fact.file) === fact.real;
    case "content":
      return layoutDigest(fact.file) === fact.digest;
    case "presence":
      return unlessUnreadable(() => regularFile(fact.file)) === fact.present;
  }
}

function realPath(file: string): string | undefined {
  return unlessUnreadable(() => fs.realpathSync.native(file));
}

/** The digest of a regular file, `null` for no file, or `undefined` without a read. */
export function layoutDigest(file: string): string | null | undefined {
  return unlessUnreadable(() =>
    regularFile(file)
      ? createHash("sha256").update(fs.readFileSync(file)).digest("hex")
      : null,
  );
}

function unlessUnreadable<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}
