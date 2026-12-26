import traverseModule from "@babel/traverse";
import type { File, Node } from "@babel/types";

import { entryReader, type CodeChange } from "./change-maps.js";
import { parseModule, uniqueName, type ModuleForm } from "./module-edits.js";
import { enoughFound, jsxTags, type Tag } from "./moved-positions.js";
import type { Edit, StorySite } from "./story-body-edits.js";
import { TextLines } from "./text-lines.js";

const traverse = traverseModule.default;

/** A 1-based position that a compiled call names, and its tag in the code before the compiler. */
export interface CompiledTag {
  line: number;
  column: number;
  tag: Tag | undefined;
}

interface DevelopmentCall {
  line: number;
  column: number;
  start: number;
  type: string;
  /** The file name in the call, when the code shows it. */
  fileName: string | undefined;
  /** The start of the properties of the call site. */
  site: number;
}

/**
 * The tags of the development calls that a change compiled. The own compiler of
 * Vite names positions in its input. Another plugin can move the JSX before it
 * compiles it in the same hook, so only its source map leads a call to its tag.
 * It gives nothing for a change that compiled no JSX.
 */
export function compiledTags(
  change: CodeChange,
  form: ModuleForm,
  viteCompiler: boolean,
): { tags: CompiledTag[]; moved: boolean } | undefined {
  const { before, after } = change;
  if (!after.includes("jsxDEV")) return;
  const named = namedPositions(after);
  if (named.length <= namedPositions(before).length) return;
  const lines = new TextLines(before);
  const tags = new Map(jsxTags(before).map((tag) => [tag.offset, tag]));
  const namedTag = ({ line, column }: { line: number; column: number }) =>
    tags.get(lines.offset(line - 1, column - 1));
  if (viteCompiler)
    return {
      tags: named.map((site) => ({ ...site, tag: namedTag(site) })),
      moved: false,
    };

  const ast = parseModule(after, form);
  if (!ast) return;
  const names = moduleNames(ast);
  if (!names.runtime) return;
  const calls = developmentCalls(after, ast, names);
  const entryAt = entryReader(change, form.file);
  const mapped = calls.map((call) => {
    const entry = entryAt?.(call.start);
    const tag = entry && tags.get(entry.authored);
    if (
      tag &&
      /^(?:\s|\/\*[^]*?\*\/|\()*$/u.test(
        after.slice(entry.start, call.start),
      ) &&
      hasType(before.slice(tag.offset + 1, tag.offset + tag.length), call)
    )
      return tag;
  });
  const known = enoughFound(mapped, Math.min(calls.length, tags.size))
    ? mapped
    : [];
  return {
    tags: calls.map((call, index) => ({ ...call, tag: known[index] })),
    moved:
      !calls.length ||
      calls.some(
        (call, index) =>
          !known[index] ||
          known[index] !== namedTag(call) ||
          call.fileName !== form.siteName,
      ),
  };
}

function namedPositions(code: string) {
  return Array.from(
    code.matchAll(/lineNumber:\s*([\de]+),\s*columnNumber:\s*([\de]+)/gu),
    ([, line, column]) => ({ line: Number(line), column: Number(column) }),
  );
}

function hasType(name: string, { type }: DevelopmentCall): boolean {
  return name === type || (name === ">" && /(?:^|\W|_)Fragment$/u.test(type));
}

/** The calls of the imported development factories, also as `(0, jsxDEV)(…)`. */
function developmentCalls(
  code: string,
  ast: File,
  { factories, strings }: ModuleNames,
): DevelopmentCall[] {
  const calls: DevelopmentCall[] = [];
  traverse(ast, {
    CallExpression({ node, scope }) {
      const [type, , , , source] = node.arguments;
      if (!type || source?.type !== "ObjectExpression") return;
      const callee =
        node.callee.type === "SequenceExpression"
          ? node.callee.expressions.at(-1)!
          : node.callee;
      const factory = textOf(code, callee);
      if (!factories.has(factory)) return;
      if (scope.getBinding(factory.split(".")[0]!)?.kind !== "module") return;
      const [name, line, column] = [
        "fileName",
        "lineNumber",
        "columnNumber",
      ].map((name) => {
        const property = source.properties.find(
          (property) =>
            property.type === "ObjectProperty" &&
            property.key.type === "Identifier" &&
            property.key.name === name,
        );
        return property?.type === "ObjectProperty" ? property.value : undefined;
      });
      if (line?.type !== "NumericLiteral" || column?.type !== "NumericLiteral")
        return;
      calls.push({
        line: line.value,
        column: column.value,
        fileName:
          name?.type === "Identifier"
            ? strings.get(name.name)
            : name?.type === "StringLiteral"
              ? name.value
              : undefined,
        site: source.start! + 1,
        start: node.start!,
        type: type.type === "StringLiteral" ? type.value : textOf(code, type),
      });
    },
  });
  return calls;
}

function textOf(code: string, { start, end }: Node): string {
  return code.slice(start!, end!);
}

interface ModuleNames {
  /** The import specifier of the JSX runtime whose development factory the module uses. */
  runtime?: string;
  /** The names of the development factory. */
  factories: Set<string>;
  /** The strings that variables hold, such as `_jsxFileName`. */
  strings: Map<string, string>;
}

function moduleNames({ program }: File): ModuleNames {
  const factories = new Set<string>();
  const strings = new Map<string, string>();
  let runtime: string | undefined;
  for (const node of program.body) {
    if (
      node.type === "ImportDeclaration" &&
      node.source.value.endsWith("/jsx-dev-runtime")
    )
      for (const specifier of node.specifiers) {
        const { name } = specifier.local;
        if (specifier.type !== "ImportSpecifier")
          factories.add(`${name}.jsxDEV`);
        else if (
          (specifier.imported.type === "Identifier"
            ? specifier.imported.name
            : specifier.imported.value) === "jsxDEV"
        )
          factories.add(name);
        else continue;
        runtime ??= node.source.value;
      }
    if (node.type === "VariableDeclaration")
      for (const { id, init } of node.declarations)
        if (id.type === "Identifier" && init?.type === "StringLiteral")
          strings.set(id.name, init.value);
  }
  return { ...(runtime && { runtime }), factories, strings };
}

/**
 * The insertions that give the runtime the authored positions of a compiled
 * module. A call that names another file, such as the file without the query of
 * its variant, gets the full id of the module. Without a position, it then has
 * no source.
 */
export function siteInsertions(
  code: string,
  form: ModuleForm,
  sites: readonly StorySite[],
  /** Each call names the full id already, as those of the compiler of Vite do. */
  namesModule: boolean,
): Edit[] | undefined {
  const ast = parseModule(code, form);
  const start = ast?.program.body[0]?.start;
  if (!ast || typeof start !== "number") return;
  const names = moduleNames(ast);
  // The JSX runtime of the project gives no `moklyStory` when Mokly does not wrap it.
  if (!names.runtime) return;
  const id = JSON.stringify(form.siteName);
  const helper = uniqueName(code, "__moklyMoved");
  const add = [id, JSON.stringify(sites), JSON.stringify(form.file)].join(",");
  const insertions = [
    {
      start,
      text: `;import * as ${helper} from ${JSON.stringify(names.runtime)};${helper}.moklyStory?.jsxSites.add(${add});`,
    },
  ];
  if (!namesModule)
    for (const { fileName, site } of developmentCalls(code, ast, names))
      if (fileName !== form.siteName)
        insertions.push({ start: site, text: `moklyModule:${id},` });
  return insertions.map(({ start, text }) => ({ start, end: start, text }));
}
