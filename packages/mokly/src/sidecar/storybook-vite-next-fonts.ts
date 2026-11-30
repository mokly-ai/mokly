import path from "node:path";

import { parse } from "@babel/parser";
import type { Plugin, PluginOption } from "vite";

export const nextFontModulePrefix = "\0virtual:next-font:";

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
      resolveId(source, importer, options) {
        return resolveId.call(
          this,
          localFontRequest(source, project),
          importer,
          options,
        );
      },
      async load(id, options) {
        const result = await load.call(this, id, options);
        if (
          typeof result !== "string" ||
          !id.startsWith(nextFontModulePrefix) ||
          this.environment.config.consumer !== "server"
        )
          return result;
        return serverFontSource(result) ?? result;
      },
    };
  });
}

/** SWC writes a project-relative path and the font plugin resolves it from cwd. */
function localFontRequest(source: string, project: string): string {
  const cwd = process.cwd();
  if (cwd === project) return source;
  const queryAt = source.indexOf("?");
  if (queryAt < 0) return source;
  const target = source.slice(0, queryAt);
  if (!/(?:^|[/\\])next[/\\]font[/\\]local[/\\]target\.css$/u.test(target))
    return source;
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

/** Read the CSS literals and export from the installed plugin's generated module. */
function serverFontSource(source: string): string | undefined {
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
  for (const match of faces.matchAll(
    /(^[ \t]*src: url\()(\/@fs\/[^\r\n]*)(?=\);[ \t]*$)/gmu,
  )) {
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
