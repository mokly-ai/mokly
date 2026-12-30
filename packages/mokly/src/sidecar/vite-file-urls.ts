import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import type { Plugin } from "vite";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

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
    async function (id, ...rest) {
      const urls = await fileUrlPaths(current().paths, this.environment, id);
      if (!urls) return load.call(this, id, ...rest);
      const result = await load.call(marked(this, origin), id, ...rest);
      if (!result || typeof result === "string") return result;
      const code = result.code?.toString();
      const found = code && literal.exec(code)?.[0];
      if (!found) return result;
      const url = (JSON.parse(found) as string)
        .slice(origin.length)
        .replace(write(urls.vite), () => write(urls.portable));
      return {
        ...result,
        code: code.replace(found, () => JSON.stringify(url)),
      };
    };
  for (const plugin of plugins) {
    const write = hooks.get(plugin.name);
    const { load } = plugin;
    if (!write || !load) continue;
    const wrapped =
      typeof load === "function"
        ? wrap(load, write)
        : { ...load, handler: wrap(load.handler, write) };
    // A frozen plugin of the setup can have the name of a plugin of Vite.
    Reflect.set(plugin, "load", wrapped);
  }
}

/** The context of a load whose own reads of `server.origin` give `origin`. */
function marked(context: LoadContext, origin: string): LoadContext {
  const { environment } = context;
  const config = environment.getTopLevelConfig();
  const server = Object.create(config.server, { origin: { value: origin } });
  const view = Object.create(config, { server: { value: server } });
  return withMember(
    context,
    "environment",
    withMember(environment, "getTopLevelConfig", () => view),
  );
}

/** `object` with another value for one member. Each other member keeps its receiver. */
function withMember<T extends object, K extends keyof T>(
  object: T,
  member: K,
  value: T[K],
): T {
  return new Proxy({} as T, {
    get(_, name) {
      if (name === member) return value;
      const own: unknown = Reflect.get(object, name);
      return typeof own === "function" ? own.bind(object) : own;
    },
  });
}

/** Vite's path of a file outside its root, and that path without the checkout. */
async function fileUrlPaths(
  paths: ModulePaths,
  environment: LoadContext["environment"],
  id: string,
): Promise<{ vite: string; portable: string } | undefined> {
  const { root: folder, server } = environment.getTopLevelConfig();
  const requested = viteFile(id);
  const inRoot = id.startsWith(folder.replace(/\/?$/, "/"));
  // A page can load a URL with the origin of the setup from the server there.
  if (!requested || inRoot || server.origin || environment.config.isBundled)
    return;
  let file: string;
  try {
    file = await paths.resolve(requested);
  } catch {
    return;
  }
  const vite = path.posix.join("/@fs/", requested);
  const name = checkoutPath(paths, file);
  if (name === undefined) return { vite, portable: `/@fs/${paths.name(file)}` };
  const root = checkoutPath(
    paths,
    await fs.realpath(folder).catch(() => folder),
  );
  const prefix = root && `${root}/`;
  const portable =
    prefix !== undefined && name.startsWith(prefix)
      ? `/${name.slice(prefix.length)}`
      : `/@fs/${name}`;
  return { vite, portable };
}

/**
 * The path from the root of the checkout that holds `file`. The base side also reads
 * the checkout of its installation, for packages and for a root with a fixed path.
 */
function checkoutPath(paths: ModulePaths, file: string): string | undefined {
  const checkout = [paths.sourceRoot, paths.dependencyRoot].find(
    (root) => root !== undefined && inside(root, file),
  );
  return checkout === undefined ? undefined : logical(checkout, file);
}
