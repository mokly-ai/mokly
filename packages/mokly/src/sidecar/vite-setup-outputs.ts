import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { isRecord } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { logical } from "./path-scope.js";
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
  texts: string[] = [];
  /** The digests of the texts of each file that the setup wrote before its first read. */
  private readonly files = new Map<string, string[]>();
  /** The files that the setup read again with other bytes. */
  private readonly rewritten = new Set<string>();
  private readonly compiled = new Map<string, Compiled>();

  constructor(private readonly paths: ModulePaths) {}

  /**
   * Note a read, which is the `first` one or has the `same` bytes or others. Gives whether the
   * setup wrote the file before its first read and nobody else saved it.
   */
  read(file: string, first: boolean, same: boolean): boolean {
    if ((!first && !this.files.has(file)) || !madeFile(file)) return false;
    const texts = this.files.get(file) ?? [];
    this.files.set(file, texts);
    const text = this.text(file);
    if (texts.at(-1) !== text) texts.push(text);
    if (!first && !same) this.rewritten.add(file);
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
    const gone = (file: string) => removedFile(file) && !reached(file);
    const plain: string[] = [];
    for (const [file, texts] of this.files)
      if (gone(file)) {
        files.delete(file);
        settings.delete(file);
        const mapped = this.compiled.get(file)?.texts;
        plain.push(...texts.filter((text) => !mapped?.has(text)));
      } else if (this.rewritten.has(file))
        record.changed ??= logical(this.paths.sourceRoot, file);
    const compiled = [...this.compiled].filter(([file]) => gone(file));
    for (const [, { sources }] of compiled)
      for (const [source, digest] of sources)
        if (!wroteFile(source)) record.read(source, digest);
    // The inputs name the sources of a compiled text, so only the order of the others counts.
    this.texts = [
      ...plain,
      ...compiled.flatMap(([, { texts }]) => [...texts]).sort(),
    ];
    for (const [name, probe] of probes)
      if (probe && gone(probe.real)) probes.delete(name);
    for (const [name, target] of links) if (gone(target)) links.delete(name);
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
    for (const name of names)
      for (const folder of folders) {
        const source = reached(path.resolve(folder, name));
        if (source?.kind !== "file" || !this.paths.repositoryOwned(source.real))
          continue;
        const bytes = contents(source.real);
        if (bytes && !sources.has(source.real))
          sources.set(source.real, sha256(bytes));
        break;
      }
  }
}

function mapSources(data: string): string[] {
  try {
    const map: unknown = JSON.parse(Buffer.from(data, "base64").toString());
    if (!isRecord(map) || !Array.isArray(map.sources)) return [];
    const root = typeof map.sourceRoot === "string" ? map.sourceRoot : "";
    return map.sources
      .filter((source) => typeof source === "string")
      .map((source) =>
        path.isAbsolute(source) ? source : path.join(root, source),
      );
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
