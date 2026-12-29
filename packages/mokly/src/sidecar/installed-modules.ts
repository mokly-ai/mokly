import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { installedSyntax } from "./installed-syntax.js";
import type { InstalledSyntax } from "./installed-syntax.js";
import { walkDeclaringPaths } from "./registry-paths.js";
import { resolveNodeImport } from "./vite-node-peers.js";

type Namespace = Readonly<Record<string, unknown>>;

/** The name that Node adds to the namespace of a CommonJS module. */
const commonJsExports = "module.exports";

/** One module that Node loaded, with the values that its exports reach. */
export class InstalledModule {
  private reached: ReadonlySet<object> | undefined;
  private readonly found = new Map<object, readonly (readonly string[])[]>();
  private parsed: Promise<InstalledSyntax | undefined> | undefined;

  constructor(
    readonly url: string,
    readonly namespace: Namespace,
  ) {}

  /** The paths from the exports to a value, each with the export name first. */
  paths(value: object): readonly (readonly string[])[] {
    this.reached ??= this.reach();
    if (!this.reached.has(value)) return [];
    let paths = this.found.get(value);
    if (!paths) {
      const matches: string[][] = [];
      this.walk((candidate, path) => {
        if (candidate === value) matches.push(path());
      });
      this.found.set(value, (paths = matches));
    }
    return paths;
  }

  /** The export syntax, or none for a CommonJS module. */
  syntax(): Promise<InstalledSyntax | undefined> {
    return (this.parsed ??= readFile(fileURLToPath(this.url), "utf8").then(
      installedSyntax,
    ));
  }

  private reach(): ReadonlySet<object> {
    const reached = new Set<object>();
    this.walk((value) => reached.add(value));
    return reached;
  }

  private walk(visit: (value: object, path: () => string[]) => void): void {
    const { url, namespace } = this;
    const names = Object.keys(namespace).filter(
      (name) => name !== commonJsExports,
    );
    walkDeclaringPaths(
      new Map([[url, { namespace, names }]]),
      (value, { exportName, members }) => {
        visit(value, () => [exportName, ...members]);
        // The elements of binary data are no objects, and there can be millions.
        return !ArrayBuffer.isView(value);
      },
    );
  }
}

/** Node keeps each loaded module for the life of the process. */
const loaded = new Map<string, InstalledModule>();

export function installedModule(
  url: string,
  namespace: Namespace,
): InstalledModule {
  let module = loaded.get(url);
  if (!module) loaded.set(url, (module = new InstalledModule(url, namespace)));
  return module;
}

/**
 * The module whose own code binds the value at `path` of a loaded module. Node
 * evaluated each re-exported module with the module that re-exports it, so
 * these imports run no code.
 */
export async function declaringModule(
  module: InstalledModule,
  path: readonly string[],
): Promise<InstalledModule | undefined> {
  for (const seen = new Set<string>(); ;) {
    const [name, ...members] = path;
    const step = JSON.stringify([module.url, path]);
    if (name === undefined || seen.has(step)) return;
    seen.add(step);
    const syntax = await module.syntax();
    if (!syntax || syntax.declared.has(name)) return module;
    const forwarded = syntax.forwarded.get(name);
    let next: InstalledModule | undefined;
    if (forwarded) {
      next = await importFrom(module, forwarded.source);
      path = [...forwarded.path, ...members];
    } else if (name !== "default")
      for (const source of syntax.stars) {
        const candidate = await importFrom(module, source);
        if (!candidate || !Object.hasOwn(candidate.namespace, name)) continue;
        next = candidate;
        break;
      }
    if (!next) return;
    module = next;
  }
}

async function importFrom(
  { url: parent }: InstalledModule,
  source: string,
): Promise<InstalledModule | undefined> {
  const url = resolveNodeImport(source, parent);
  if (!url.startsWith("file:")) return;
  return loaded.get(url) ?? installedModule(url, await import(url));
}
