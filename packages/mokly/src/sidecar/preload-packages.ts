/**
 * The modules of `NODE_OPTIONS` run in a base process before the hooks of Mokly, and the base
 * sources have no installed packages. This finds the packages of these modules in the working
 * installation. It knows only these modules and the files of the base that they load, so each other
 * lookup keeps the answer of Node.
 */
import { realpathSync } from "node:fs";
import type { ResolveFnOutput } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { inside } from "./path-scope.js";
import { baseFile, isFile } from "./preload-addresses.js";
import { bareSpecifier } from "./specifier.js";

/** The variable with the folders of a base process, for it and for each process that it starts. */
const variable = "MOKLY_BASE_PRELOADS";

export class PreloadPackages {
  private readonly files = new Set<string>();

  private constructor(
    private readonly base: string,
    private readonly installation: string,
  ) {}

  /** The packages for this process, or nothing outside a base process. */
  static ofProcess(): PreloadPackages | undefined {
    const folders = process.env[variable];
    if (!folders) return undefined;
    const { base, installation } = JSON.parse(folders) as {
      base: string;
      installation: string;
    };
    return new PreloadPackages(
      realpathSync.native(base),
      realpathSync.native(installation),
    );
  }

  /** Where the installation has `importer`, when Node did not find its package `request`. */
  place(
    request: string,
    importer: string | undefined,
    error: unknown,
  ): string | undefined {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (!["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND"].includes(String(code)))
      return undefined;
    if (!importer || !bareSpecifier(request) || !this.follows(importer))
      return undefined;
    const file = folder(importer) ? path.join(importer, "any.js") : importer;
    return path.join(this.installation, path.relative(this.base, file));
  }

  /** The file for this side, or nothing when the base lacks a file of the repository. */
  side(file: string): string | undefined {
    const real = realpathSync.native(file);
    const own = baseFile(this.installation, this.base, real);
    if (own === real) return file;
    return isFile(own) ? own : undefined;
  }

  /** The same for the answer of a module hook. */
  sideAnswer(answer: ResolveFnOutput): ResolveFnOutput | undefined {
    const found = addressFile(answer.url);
    const file = found && this.side(found);
    if (found === undefined || file === found) return answer;
    if (file === undefined) return undefined;
    const url = pathToFileURL(file);
    ({ search: url.search, hash: url.hash } = new URL(answer.url));
    return { ...answer, url: url.href };
  }

  /** Follow a file that a module of `NODE_OPTIONS` loads, or such a module, without an importer. */
  follow(file: string, importer?: string): void {
    if (importer === undefined || this.follows(importer)) this.files.add(file);
  }

  followAnswer({ url }: ResolveFnOutput, importer?: string): void {
    const file = addressFile(url);
    if (file !== undefined) this.follow(file, importer);
  }

  inBase(file: string): boolean {
    return inside(this.base, file);
  }

  /** Node names the folder of the process as the importer of a module of `NODE_OPTIONS`. */
  private follows(importer: string): boolean {
    return (
      this.inBase(importer) && (this.files.has(importer) || folder(importer))
    );
  }
}

const folder = (name: string) => /[\\/]$/.test(name);

/** The file of a module address, or nothing for another address. */
export function addressFile(address: string | undefined): string | undefined {
  return address?.startsWith("file:")
    ? fileURLToPath(address.replace(/[?#].*$/, ""))
    : undefined;
}
