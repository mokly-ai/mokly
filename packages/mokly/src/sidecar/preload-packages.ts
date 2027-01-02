/**
 * The modules of `NODE_OPTIONS` run in a base process before the hooks of Mokly, and the base
 * sources have no installed packages. This finds the packages of these modules in the working
 * installation. It follows only these modules and the files of the base that they load, so each other
 * lookup keeps the answer of Node.
 */
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import type { ResolveFnOutput } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getEnvironmentData, setEnvironmentData } from "node:worker_threads";

import { inside } from "./path-scope.js";
import { baseFile, isFile, sideMark } from "./preload-addresses.js";
import type { PreloadSide } from "./preload-addresses.js";
import { bareSpecifier } from "./specifier.js";

/** What Node finds for a request, or its error. */
export type Lookup = { found: ResolveFnOutput } | { error: unknown };

export class PreloadPackages {
  private readonly files: Set<string>;
  private readonly base: string;
  private readonly installation: string;

  /** `text` is the value with `sideMark` that `preloadAnswers` gives. */
  constructor(readonly text: string) {
    const json = decodeURIComponent(text.slice(sideMark.length));
    const side = JSON.parse(json) as PreloadSide;
    this.base = side.base;
    this.installation = side.installation;
    this.files = new Set(side.files);
  }

  /** The packages for this thread. A thread can lack the variables of its process. */
  static ofThread(): PreloadPackages | undefined {
    const options = process.env["NODE_OPTIONS"] ?? "";
    const text =
      /mokly-base:[^\s"]+/.exec(options)?.[0] ?? getEnvironmentData(sideMark);
    if (typeof text !== "string") return undefined;
    setEnvironmentData(sideMark, text);
    return new PreloadPackages(text);
  }

  /** Where the installation has `importer`, when Node did not find its package `request`. */
  place(
    request: string,
    importer: string | undefined,
    error: unknown,
  ): string | undefined {
    return missing(error) &&
      importer &&
      bareSpecifier(request) &&
      this.inBase(importer) &&
      this.follows(importer)
      ? this.installed(importer)
      : undefined;
  }

  /** The same place in the installation, for a place of the base. */
  installed(place: string): string {
    if (!this.inBase(place)) return place;
    // An importer can be a folder, which ends with a separator.
    const end = /[\\/]$/.test(place) ? path.sep : "";
    return path.join(this.installation, path.relative(this.base, place), end);
  }

  /** Where the base has an answer of the installation, or nothing for a file that both sides share. */
  own({ url }: ResolveFnOutput): string | undefined {
    const found = addressFile(url);
    if (found === undefined) return undefined;
    const real = realpathSync.native(found);
    const own = baseFile(this.installation, this.base, real);
    return own === real ? undefined : own;
  }

  /**
   * The answer to `request` for a file of the repository that the base has as `own`. `self` is what
   * Node finds for the same request from there, because a package can name itself by the `exports` of
   * its commit.
   */
  sideAnswer(
    request: string,
    answer: ResolveFnOutput,
    own: string,
    self: Lookup,
  ): ResolveFnOutput | undefined {
    if ("error" in self) {
      if (!missing(self.error)) return undefined;
    } else if (this.inBase(addressFile(self.found.url) ?? ""))
      return self.found;
    const file = this.main(request, own) ?? own;
    if (!isFile(file)) return undefined;
    const url = pathToFileURL(file);
    ({ search: url.search, hash: url.hash } = new URL(answer.url));
    // Node reads the format from the package of the base.
    return { url: url.href, importAttributes: answer.importAttributes };
  }

  /** The main file that the package `name` of the base has, when `own` is a file of this package. */
  private main(name: string, own: string): string | undefined {
    const require = createRequire(own);
    for (
      let folder = path.dirname(own);
      this.inBase(folder);
      folder = path.dirname(folder)
    )
      try {
        const text = readFileSync(path.join(folder, "package.json"), "utf8");
        const manifest = JSON.parse(text) as Record<string, unknown>;
        if (manifest["name"] !== name) continue;
        return manifest["exports"] == null
          ? require.resolve(folder)
          : undefined;
      } catch {
        continue;
      }
    return undefined;
  }

  /** Follow a file that a followed file loads. A tool can also load files for the project. */
  follow(file: string, importer: string | undefined): void {
    if (importer === undefined || !this.follows(importer)) return;
    if (this.inBase(importer) || !this.inBase(file)) this.files.add(file);
  }

  followAnswer({ url }: ResolveFnOutput, importer: string | undefined): void {
    const file = addressFile(url);
    if (file !== undefined) this.follow(file, importer);
  }

  /** Follow a loader that a module of `NODE_OPTIONS` registers. */
  followLoader(file: string): void {
    this.files.add(file);
  }

  follows(importer: string): boolean {
    return this.files.has(importer);
  }

  inBase(file: string): boolean {
    return inside(this.base, file);
  }
}

const missing = (error: unknown): boolean =>
  ["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND"].includes(
    String((error as NodeJS.ErrnoException | undefined)?.code),
  );

/** The file of a module address, or nothing for another address. */
export function addressFile(address: string | undefined): string | undefined {
  return address?.startsWith("file:")
    ? fileURLToPath(address.replace(/[?#].*$/, ""))
    : undefined;
}
