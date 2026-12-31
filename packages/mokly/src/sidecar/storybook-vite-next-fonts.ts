import { createHash } from "node:crypto";
import path from "node:path";

import { parse } from "@babel/parser";
import type { Plugin, PluginOption } from "vite";

import { isRecord } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { viteConfigLookup } from "./vite-config-resolution.js";
import { viteFile } from "./vite-urls.js";

export const nextFontModulePrefix = "\0virtual:next-font:";

const localFontTarget = /(?:^|[/\\])next[/\\]font[/\\]local[/\\]target\.css$/u;
const localFontUrls = /(^[ \t]*src: url\()(\/@fs\/[^\r\n]*)(?=\);[ \t]*$)/gmu;

/** Keep the framework's font resolution and default export in the server graph. */
export function withNextFonts(
  plugins: PluginOption[],
  directory = process.cwd(),
): PluginOption[] {
  const project = path.resolve(directory);
  return plugins.map((plugin) => {
    if (
      !plugin ||
      !("name" in plugin) ||
      plugin.name !== "vite-plugin-storybook-nextjs-font"
    )
      return plugin;
    const fontPlugin: Plugin = plugin;
    const { resolveId, load } = fontPlugin;
    if (typeof resolveId !== "function" || typeof load !== "function")
      return plugin;
    return {
      ...fontPlugin,
      async resolveId(source, importer, options) {
        const queryAt = source.indexOf("?");
        const local =
          queryAt >= 0 && localFontTarget.test(source.slice(0, queryAt));
        const result = await resolveId.call(
          this,
          local ? localFontRequest(source, queryAt, project) : source,
          importer,
          options,
        );
        if (
          !local ||
          typeof result !== "object" ||
          !result ||
          (this.environment.config.consumer !== "server" &&
            this.environment.mode !== "build")
        )
          return result;
        const paths = viteConfigLookup()?.paths;
        const declaration =
          paths &&
          (await portableLocalFont(result.meta?.fontFaceDeclaration, paths));
        return declaration
          ? {
              ...result,
              meta: { ...result.meta, fontFaceDeclaration: declaration },
            }
          : result;
      },
      async load(id, options) {
        const result = await load.call(this, id, options);
        if (
          typeof result !== "string" ||
          !id.startsWith(nextFontModulePrefix) ||
          (this.environment.config.consumer !== "server" &&
            this.environment.mode !== "build")
        )
          return result;
        return (
          serverFontSource(result, this.environment.mode === "build") ?? result
        );
      },
    };
  });
}

/** SWC writes a project-relative path and the font plugin resolves it from cwd. */
function localFontRequest(
  source: string,
  queryAt: number,
  project: string,
): string {
  const cwd = process.cwd();
  if (cwd === project) return source;
  const target = source.slice(0, queryAt);
  const query: unknown = JSON.parse(source.slice(queryAt + 1));
  if (
    !query ||
    typeof query !== "object" ||
    !("path" in query) ||
    typeof query.path !== "string"
  )
    return source;
  const file = path.relative(cwd, path.resolve(project, query.path));
  return `${target}?${JSON.stringify({ ...query, path: file })}`;
}

/** Let Storybook derive the exported names and rules from one portable family. */
async function portableLocalFont(declaration: unknown, paths: ModulePaths) {
  if (!isRecord(declaration)) return;
  const { id, fontFamily, fontFaceCSS, styles, weights, variable } =
    declaration;
  if (
    typeof id !== "string" ||
    id !== fontFamily ||
    typeof fontFaceCSS !== "string"
  )
    return;
  const urls = new Set(
    Array.from(fontFaceCSS.matchAll(localFontUrls), (match) => match[2]!),
  );
  if (!urls.size) return;
  const files = new Map<string, string>();
  for (const url of urls)
    files.set(url, paths.name(await paths.resolve(viteFile(url)!)));

  const withFamily = (family: string) =>
    fontFaceCSS.replace(
      /^([ \t]*font-family: )([^;\r\n]+)(?=;[ \t]*$)/gmu,
      (match, prefix: string, name: string) =>
        name === id ? prefix + family : match,
    );
  const logicalFaces = withFamily("").replace(
    localFontUrls,
    (_, prefix: string, url: string) => prefix + JSON.stringify(files.get(url)),
  );
  const digest = createHash("sha256")
    .update(JSON.stringify([logicalFaces, styles, weights, variable]))
    .digest("hex");
  const family = `font-${digest}`;
  return {
    ...declaration,
    id: family,
    fontFamily: family,
    fontFaceCSS: withFamily(family),
  };
}

/** Read the CSS literals and export from the installed plugin's generated module. */
function serverFontSource(
  source: string,
  browser: boolean,
): string | undefined {
  const { body } = parse(source, { sourceType: "module" }).program;
  const block = body.find((node) => node.type === "IfStatement")?.consequent;
  const exported = body.find(
    (node) => node.type === "ExportDefaultDeclaration",
  );
  if (
    block?.type !== "BlockStatement" ||
    exported?.start == null ||
    exported.end == null
  )
    return;
  if (browser) return source.slice(exported.start, exported.end);
  const literals = new Map<string, string>();
  for (const node of block.body) {
    if (node.type !== "VariableDeclaration") continue;
    for (const { id, init } of node.declarations) {
      if (
        id.type !== "Identifier" ||
        init?.type !== "TemplateLiteral" ||
        init.expressions.length
      )
        continue;
      const css = init.quasis[0]?.value.cooked;
      if (css != null) literals.set(id.name, css);
    }
  }
  const faces = literals.get("fontDeclarations");
  const classes = literals.get("classNamesCSS");
  if (faces === undefined || classes === undefined) return;
  const imports = new Map<string, string>();
  const css: string[] = [];
  let offset = 0;
  for (const match of faces.matchAll(localFontUrls)) {
    const file = match[2]!;
    const binding = imports.get(file) ?? `fontAsset${imports.size}`;
    imports.set(file, binding);
    css.push(
      JSON.stringify(faces.slice(offset, match.index + match[1]!.length)),
      binding,
    );
    offset = match.index + match[0].length;
  }
  css.push(JSON.stringify(faces.slice(offset) + classes));
  return [
    'import runtime from "mokly:runtime";',
    ...[...imports].map(
      ([file, binding]) =>
        `import ${binding} from ${JSON.stringify(`${file}?url`)};`,
    ),
    `runtime.nextFont(${css.join(" + ")});`,
    source.slice(exported.start, exported.end),
  ].join("\n");
}
