import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";

import type { Plugin, ResolvedConfig } from "vite";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile, viteModuleSuffix } from "./vite-urls.js";

type Load = Exclude<NonNullable<Plugin["load"]>, { handler: unknown }>;

/** How a hook of Vite writes the path of a file URL into the code of its module. */
interface UrlText {
  read: (path: string) => string;
  write: (path: string) => string;
}

/** The hooks of Vite that give a module the URL of a file. */
const hooks: ReadonlyMap<string, UrlText> = new Map([
  ["vite:asset", { read: decodeURI, write: encodeURI }],
  ["vite:worker", { read: String, write: String }],
]);

/** Vite's URL of a file outside its root is this prefix and the absolute path. */
const outsideRoot = "/@fs/";

/**
 * Gives a file URL that Vite builds the same text in each checkout. Vite starts
 * each such URL with `server.origin`, so an origin that only this setup knows
 * finds the URL in the code of a module, and no other text of that module.
 */
export class ViteFileUrls {
  private readonly origin = `https://mokly-file-${randomBytes(12).toString("hex")}.invalid`;
  private readonly literal = new RegExp(`"${this.origin}(?:[^"\\\\]|\\\\.)*"`);
  private readonly marks = new AsyncLocalStorage<string>();

  constructor(private readonly current: () => Pick<ViteInputs, "paths">) {}

  /** Let the hooks that run inside `marks` read the marker, and no other code. */
  configure(config: ResolvedConfig): void {
    const { marks } = this;
    let { origin } = config.server;
    Object.defineProperty(config.server, "origin", {
      configurable: true,
      enumerable: true,
      get: () => marks.getStore() ?? origin,
      set: (value: string | undefined) => {
        origin = value;
      },
    });
  }

  hook(plugins: Plugin[]): void {
    for (const plugin of plugins) {
      const text = hooks.get(plugin.name);
      const { load } = plugin;
      if (!text || !load) continue;
      plugin.load =
        typeof load === "function"
          ? this.wrap(load, text)
          : { ...load, handler: this.wrap(load.handler, text) };
    }
  }

  private wrap(load: Load, text: UrlText): Load {
    const mapped = this.load.bind(this, text);
    return function (id, options) {
      return mapped(this.environment.getTopLevelConfig(), () =>
        load.call(this, id, options),
      );
    };
  }

  private async load(
    text: UrlText,
    config: ResolvedConfig,
    run: () => ReturnType<Load>,
  ): Promise<Awaited<ReturnType<Load>>> {
    // A page can load a URL with the origin of the setup from the server there.
    if (config.server.origin) return run();
    const result = await this.marks.run(this.origin, async () => run());
    if (!result || typeof result === "string") return result;
    const code = result.code?.toString();
    const literal = code && this.literal.exec(code)?.[0];
    if (!literal) return result;
    const url = (JSON.parse(literal) as string).slice(this.origin.length);
    const portable = JSON.stringify(await this.portable(url, text, config));
    return { ...result, code: code.replace(literal, () => portable) };
  }

  /** Vite's own URL of the file, as in a checkout at the root of the file system. */
  private async portable(
    url: string,
    text: UrlText,
    { base: configured, root: folder }: ResolvedConfig,
  ): Promise<string> {
    const suffix = viteModuleSuffix(url);
    const address = text.read(url.slice(0, url.length - suffix.length));
    const base = decodeURI(configured).replace(/\/$/, "");
    if (!address.startsWith(base + outsideRoot)) return url;
    const { paths } = this.current();
    const file = await paths.resolve(viteFile(address.slice(base.length))!);
    const name = repositoryPath(paths, file);
    const root = logical(
      paths.sourceRoot,
      await fs.realpath(folder).catch(() => folder),
    );
    const prefix = root && `${root}/`;
    const path = name.startsWith(prefix)
      ? `/${name.slice(prefix.length)}`
      : outsideRoot + name;
    return text.write(base + path) + suffix;
  }
}

/** The base side reads its packages from the checkout of the installation. */
function repositoryPath(paths: ModulePaths, file: string): string {
  const checkout = [paths.sourceRoot, paths.dependencyRoot].find(
    (root) => root !== undefined && inside(root, file),
  );
  return checkout === undefined ? paths.name(file) : logical(checkout, file);
}
