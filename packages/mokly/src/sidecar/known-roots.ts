import { realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface KnownRoot {
  file: string;
  real: string;
  windows: boolean;
  /** Whether the root is the home folder or the temporary folder. */
  personal: boolean;
}

/**
 * The folders whose paths a diagnostic can hold, by each spelling: `folders`,
 * the home folder, and the temporary folder. A known root shows how far a path
 * goes, also when the name of a folder holds a space.
 */
export class KnownRoots {
  private readonly roots = new Map<string, KnownRoot>();

  constructor(folders: Iterable<string | undefined>) {
    for (const folder of new Set(folders))
      if (folder !== undefined) this.add(folder, false);
    for (const folder of [homeFolder(), os.tmpdir()])
      if (folder !== undefined) this.add(folder, true);
  }

  get spellings(): string[] {
    return [...this.roots.keys()];
  }

  find(spelling: string): KnownRoot | undefined {
    const key = spelling.replace(/^file:/iu, "file:");
    const exact = this.roots.get(key);
    if (exact) return exact;
    const lower = key.toLowerCase();
    return [...this.roots].find(
      ([alias, root]) => root.windows && alias.toLowerCase() === lower,
    )?.[1];
  }

  private add(folder: string, personal: boolean): void {
    const windows = path.sep === "\\" || /^(?:[a-z]:[\\/]|\\\\)/iu.test(folder);
    const platform = windows ? path.win32 : path.posix;
    if (!platform.isAbsolute(folder)) return;
    const plain = platform.resolve(folder);
    const real = path.isAbsolute(plain) ? realPath(plain) : plain;
    for (const file of new Set([plain, real])) {
      if (file === platform.parse(file).root) continue;
      const spellings = [file, pathToFileURL(file, { windows }).href];
      if (windows) spellings.push(file.replaceAll("\\", "/"));
      for (const spelling of spellings)
        if (!this.roots.has(spelling))
          this.roots.set(spelling, { file, real, windows, personal });
    }
  }
}

/** Each spelling of a root in a pattern, the longest first. */
export function rootPattern(roots: string[]): string {
  const spellings = roots
    .toSorted((a, b) => b.length - a.length)
    .map((root) => root.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
  return `(?:${spellings.join("|") || "(?!)"})`;
}

function homeFolder(): string | undefined {
  try {
    return os.homedir();
  } catch {
    // A process without HOME can run as a user without an account entry.
    return;
  }
}

function realPath(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    return file;
  }
}
