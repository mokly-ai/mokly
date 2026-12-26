import { transformSync } from "@babel/core";
import MagicString from "magic-string";
import { transformWithOxc, type Plugin } from "vite";

import { JsxSites } from "../../packages/mokly/src/sidecar/jsx-sites.js";
import type { ModuleForm } from "../../packages/mokly/src/sidecar/module-edits.js";
import {
  followJsx,
  reportJsxMoves,
} from "../../packages/mokly/src/sidecar/vite-moved-jsx.js";

const file = "/app/use.tsx";
const form: ModuleForm = {
  file,
  siteName: file,
  kind: "esm",
  typescript: true,
  jsx: true,
};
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
) {
  const list = plugins as Plugin[];
  reportJsxMoves([...list, ...(others as Plugin[])]);
  const context = {};
  followJsx(context as never, form, text, undefined);
  let result: Exclude<HookResult, string | undefined> = { code: text };
  for (const plugin of list) {
    const next = (await hookOf(plugin).call(
      context,
      result.code,
      file,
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
  const calls = code.matchAll(
    /label: "(\w+)"[^]*?lineNumber: (\d+),\s*columnNumber: (\d+)/gu,
  );
  return Object.fromEntries(
    Array.from(calls, ([, label, line, column]) => {
      const place = sites.source({
        fileName: file,
        lineNumber: Number(line),
        columnNumber: Number(column),
      });
      return [label, place && [place.lineNumber, place.columnNumber]];
    }),
  );
}
