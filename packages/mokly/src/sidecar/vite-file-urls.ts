import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";

import type { Plugin, ResolvedConfig } from "vite";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile, viteModuleSuffix } from "./vite-urls.js";

type Load = Exclude<NonNullable<Plugin["load"]>, { handler: unknown }>;
type LoadContext = ThisParameterType<Load>;

/** The hooks of Vite that give a module a file URL, and how each writes its path. */
const hooks: ReadonlyMap<string, (path: string) => string> = new Map([
  ["vite:asset", encodeURI],
  ["vite:worker", String],
]);

/**
 * Gives the URL of a file outside the Vite root the same text in each checkout.
 * Vite starts such a URL with `server.origin`. These hooks read an origin that only
 * this setup knows, so it finds the URL in the code of a module. All other code,
 * the callbacks of the setup included, keeps the config of the setup.
 */
export function hookViteFileUrls(
  plugins: Plugin[],
  current: () => Pick<ViteInputs, "paths">,
): void {
  const origin = `https://mokly-file-${randomBytes(12).toString("hex")}.invalid`;
  const literal = new RegExp(`"${origin}(?:[^"\\\\]|\\\\.)*"`);
  const wrap = (load: Load, write: (path: string) => string): Load =>
    async function (id, options) {
      const config = this.environment.getTopLevelConfig();
      const path = await portablePath(current().paths, config, id);
      if (path === undefined) return load.call(this, id, options);
      const result = await load.call(marked(this, origin), id, options);
      if (!result || typeof result === "string") return result;
      const code = result.code?.toString();
      const found = code && literal.exec(code)?.[0];
      if (!found) return result;
      const base = decodeURI(config.base).replace(/\/$/, "");
      const url = write(base + path) + viteModuleSuffix(JSON.parse(found));
      return {
        ...result,
        code: code.replace(found, () => JSON.stringify(url)),
      };
    };
  for (const plugin of plugins) {
    const write = hooks.get(plugin.name);
    const { load } = plugin;
    if (!write || !load) continue;
    plugin.load =
      typeof load === "function"
        ? wrap(load, write)
        : { ...load, handler: wrap(load.handler, write) };
  }
}

/** The context of a load whose own reads of `server.origin` give `origin`. */
function marked(context: LoadContext, origin: string): LoadContext {
  const { environment } = context;
  const config = environment.getTopLevelConfig();
  const server = Object.create(config.server, { origin: { value: origin } });
  const view = Object.create(config, { server: { value: server } });
  return Object.create(context, {
    environment: {
      value: Object.create(environment, {
        getTopLevelConfig: { value: () => view },
      }),
    },
  });
}

/** Vite's own path of the file, as in a checkout at the root of the file system. */
async function portablePath(
  paths: ModulePaths,
  { root: folder, server }: ResolvedConfig,
  id: string,
): Promise<string | undefined> {
  const requested = viteFile(id);
  const inRoot = id.startsWith(folder.replace(/\/?$/, "/"));
  // A page can load a URL with the origin of the setup from the server there.
  if (!requested || inRoot || server.origin) return;
  let file: string;
  try {
    file = await paths.resolve(requested);
  } catch {
    return;
  }
  // The base side reads its packages from the checkout of the installation.
  const checkout = [paths.sourceRoot, paths.dependencyRoot].find(
    (root) => root !== undefined && inside(root, file),
  );
  if (checkout === undefined) return `/@fs/${paths.name(file)}`;
  const name = logical(checkout, file);
  const root = logical(
    paths.sourceRoot,
    await fs.realpath(folder).catch(() => folder),
  );
  const prefix = root && `${root}/`;
  return name.startsWith(prefix)
    ? `/${name.slice(prefix.length)}`
    : `/@fs/${name}`;
}
