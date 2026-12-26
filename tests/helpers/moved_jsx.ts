import { transformSync } from "@babel/core";
import MagicString from "magic-string";
import { transformWithOxc, type Plugin } from "vite";

import { JsxSites } from "../../packages/mokly/src/sidecar/jsx-sites.js";
import type { ModuleForm } from "../../packages/mokly/src/sidecar/module-edits.js";
import { transformStoryBodies } from "../../packages/mokly/src/sidecar/story-body-transform.js";
import {
  followJsx,
  placeJsx,
  reportJsxMoves,
} from "../../packages/mokly/src/sidecar/vite-moved-jsx.js";

export const file = "/app/use.tsx";
const formOf = (siteName: string): ModuleForm => ({
  file,
  siteName,
  kind: "esm",
  typescript: true,
  jsx: true,
});
type Hook = (this: object, code: string, id: string) => unknown;
type HookResult = string | { code: string; map?: unknown } | undefined;

/** The JSX compiler of Vite. */
export const compile = {
  name: "vite:oxc",
  async transform(
    code: string,
    id: string,
  ): Promise<{ code: string; map: object | undefined }> {
    const { code: compiled, map } = await transformWithOxc(code, id, {
      jsx: { runtime: "automatic", development: true },
    });
    return { code: compiled, map };
  },
};

/** The source transform of Mokly. */
export const sourceTransform = {
  name: "mokly",
  transform(this: object, code: string, id: string) {
    const result = transformStoryBodies(code, formOf(id));
    if (result) placeJsx(this as never, result.sites);
    return result?.code;
  },
};

export function edited(
  code: string,
  edit: (text: MagicString) => unknown,
  options = {},
) {
  const text = new MagicString(code);
  edit(text);
  return { code: text.toString(), map: text.generateMap(options) };
}

export function hookOf({ transform }: Pick<Plugin, "transform">): Hook {
  return (
    typeof transform === "function" ? transform : transform!.handler
  ) as Hook;
}

/** Print a module again, as a plugin that runs Babel does. */
export function printed(code: string) {
  const result = transformSync(code, {
    filename: file,
    babelrc: false,
    configFile: false,
    sourceMaps: true,
    parserOpts: { plugins: ["typescript", "jsx"] },
  })!;
  return { code: result.code!, map: result.map! };
}

/** Run a module through the hooks of plugins, as Vite does. */
export async function run(
  plugins: readonly object[],
  text: string,
  /** Plugins that Vite does not run for this module. */
  others: readonly object[] = [],
  id = file,
) {
  const list = plugins as Plugin[];
  reportJsxMoves([...list, ...(others as Plugin[])]);
  const context = {};
  followJsx(context as never, formOf(id), text);
  let result: Exclude<HookResult, string | undefined> = { code: text };
  for (const plugin of list) {
    const next = (await hookOf(plugin).call(
      context,
      result.code,
      id,
    )) as HookResult;
    if (next) result = typeof next === "string" ? { code: next } : next;
  }
  return result;
}

/** The authored line and column of each labelled use that the runtime gets. */
export function positions(code: string) {
  const sites = new JsxSites();
  const [, name, list, authoredFile] =
    /\.jsxSites\.add\(("[^"]*"),(\[[\d,[\]]*\]),("[^"]*")\)/u.exec(code) ?? [];
  if (list)
    sites.add(JSON.parse(name!), JSON.parse(list), JSON.parse(authoredFile!));
  const [, constant] = /_jsxFileName = ("[^"]*")/u.exec(code) ?? [];
  const calls = code.matchAll(
    /label:\s*"(\w+)"[^]*?(?:moklyModule:("[^"]*"),\s*)?fileName:\s*([^,]+),\s*lineNumber:\s*(\d+),\s*columnNumber:\s*(\d+)/gu,
  );
  return Object.fromEntries(
    Array.from(calls, ([, label, id, name, line, column]) => {
      const place = sites.source({
        fileName: JSON.parse(name === "_jsxFileName" ? constant! : name!),
        lineNumber: Number(line),
        columnNumber: Number(column),
        ...(id && { moklyModule: JSON.parse(id) as string }),
      });
      return [label, place && [place.lineNumber, place.columnNumber]];
    }),
  );
}
