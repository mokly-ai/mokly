import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { reached } from "./vite-setup-record.js";
import type { SetupRecord } from "./vite-setup-record.js";
import {
  endRemovals,
  madeFile,
  removedFile,
  wroteFile,
} from "./vite-written-files.js";

// Storybook's setup replaces this function of `fs` to record its own reads.
const { readFileSync } = fs;
const inlineMap = /^\/\/# sourceMappingURL=data:[^,]*;base64,(.*)$/gmu;

/** What a tool compiled into one file. */
interface Compiled {
  /** The digest of each text with a source map. */
  texts: Set<string>;
  /** The digest of each repository file that the source map of a text names. */
  sources: Map<string, string>;
}

/**
 * The files that a setup wrote before it read them. Some tools write a compiled module beside
 * its source, load it, and remove it. Such a file is an output, also with a new name each time.
 */
export class SetupOutputs {
  /** The digest of each text of a removed file. Two sides with different texts differ. */
  readonly texts = new Set<string>();
  /** The digest of each text of each file that the setup wrote before its first read. */
  private readonly files = new Map<string, Set<string>>();
  private readonly compiled = new Map<string, Compiled>();

  constructor(private readonly paths: ModulePaths) {}

  /**
   * Note a read after the `prior` one. Gives whether the record keeps this read: it is the
   * first one, or the setup wrote the file and nobody else saved it.
   */
  read(file: string, prior: unknown): boolean {
    const first = prior === undefined;
    if ((!first && !this.files.has(file)) || !madeFile(file)) return first;
    const texts = this.files.get(file) ?? new Set();
    this.files.set(file, texts.add(this.text(file)));
    return true;
  }

  /** Note the load of a module that is no input, such as one that Vite writes into `node_modules`. */
  load(file: string): void {
    if (madeFile(file)) this.text(file);
  }

  /**
   * Add the compiled files that one load of the setup wrote. A PostCSS config can write another
   * text in each load, and equal builds must have equal digests. So no other text counts.
   */
  join({ compiled }: SetupOutputs): void {
    for (const [file, output] of compiled) this.compiled.set(file, output);
  }

  /** Leave out of the `record` each file that the setup removed after its last write. */
  async drop(record: SetupRecord): Promise<void> {
    if (!this.files.size && !this.compiled.size) return;
    // A tool can go on before its removal ends.
    await endRemovals();
    const { files, settings, probes, links } = record;
    const gone = new Set(
      [...this.files.keys(), ...this.compiled.keys()].filter(
        (file) => removedFile(file) && !reached(file),
      ),
    );
    for (const file of gone) {
      files.delete(file);
      settings.delete(file);
      const { texts = [], sources = [] } = this.compiled.get(file) ?? {};
      for (const text of [...(this.files.get(file) ?? []), ...texts])
        this.texts.add(text);
      for (const [source, digest] of sources)
        if (!wroteFile(source)) record.read(source, digest);
    }
    for (const [name, probe] of probes)
      if (probe && gone.has(probe.real)) probes.delete(name);
    for (const [name, target] of links)
      if (gone.has(target)) links.delete(name);
  }

  /** Give the digest of the text without its source map, its name, and the checkout folder. */
  private text(file: string): string {
    let map: string | undefined;
    let text = (contents(file) ?? "").toString();
    text = text.replace(inlineMap, (_line, data: string) => {
      map = data;
      return "";
    });
    const { sourceRoot } = this.paths;
    for (const part of [
      path.basename(file),
      pathToFileURL(sourceRoot).href,
      JSON.stringify(sourceRoot).slice(1, -1),
      sourceRoot,
    ])
      text = text.replaceAll(part, "");
    const digest = sha256(text);
    if (map !== undefined) this.compile(file, digest, mapSources(map));
    return digest;
  }

  private compile(file: string, text: string, names: string[]): void {
    const { texts, sources } = this.compiled.get(file) ?? {
      texts: new Set(),
      sources: new Map<string, string>(),
    };
    this.compiled.set(file, { texts: texts.add(text), sources });
    // Some tools name a source from the folder of the process and not from that of the module.
    const folders = [path.dirname(file), this.paths.sourceRoot];
    for (const name of names) {
      for (const folder of folders) {
        const source = path.resolve(folder, name);
        const bytes = this.paths.repositoryOwned(source) && contents(source);
        if (!bytes) continue;
        sources.set(source, sha256(bytes));
        break;
      }
    }
  }
}

function mapSources(data: string): string[] {
  try {
    const { sources } = JSON.parse(Buffer.from(data, "base64").toString()) as {
      sources?: unknown;
    };
    return Array.isArray(sources)
      ? sources.filter((source) => typeof source === "string")
      : [];
  } catch {
    return [];
  }
}

function contents(file: string): Buffer | undefined {
  try {
    return readFileSync(file);
  } catch {
    return undefined;
  }
}

function sha256(text: string | Buffer): string {
  return createHash("sha256").update(text).digest("hex");
}
