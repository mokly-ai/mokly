import traverseModule from "@babel/traverse";
import type { Node } from "@babel/types";

import { entryReader, type CodeChange } from "./change-maps.js";
import { parseModule, uniqueName, type ModuleForm } from "./module-edits.js";
import { enoughFound, jsxTags, type Tag } from "./moved-positions.js";
import type { StorySite } from "./story-body-edits.js";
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

  const calls = developmentCalls(after, form);
  if (!calls?.length) return;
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
    moved: calls.some(
      (call, index) => !known[index] || known[index] !== namedTag(call),
    ),
  };
}

function namedPositions(code: string) {
  return Array.from(
    code.matchAll(/lineNumber:\s*(\d+),\s*columnNumber:\s*(\d+)/gu),
    ([, line, column]) => ({ line: Number(line), column: Number(column) }),
  );
}

function hasType(name: string, { type }: DevelopmentCall): boolean {
  return name === type || (name === ">" && /(?:^|\W|_)Fragment$/u.test(type));
}

function developmentCalls(
  code: string,
  form: ModuleForm,
): DevelopmentCall[] | undefined {
  const ast = parseModule(code, form);
  if (!ast) return;
  const calls: DevelopmentCall[] = [];
  traverse(ast, {
    noScope: true,
    CallExpression({ node }) {
      const [type, , , , source] = node.arguments;
      if (!type || source?.type !== "ObjectExpression") return;
      if (!/jsxDEV\w*\)?$/u.test(textOf(code, node.callee))) return;
      const [line, column] = ["lineNumber", "columnNumber"].map((name) => {
        const property = source.properties.find(
          (property) =>
            property.type === "ObjectProperty" &&
            property.key.type === "Identifier" &&
            property.key.name === name,
        );
        return property?.type === "ObjectProperty" &&
          property.value.type === "NumericLiteral"
          ? property.value.value
          : undefined;
      });
      if (line === undefined || column === undefined) return;
      calls.push({
        line,
        column,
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

/** Text that a compiled module needs before its first statement. */
export interface Registration {
  start: number;
  text: string;
}

/** The statement that gives the runtime the authored positions of a compiled module. */
export function siteRegistration(
  code: string,
  form: ModuleForm,
  sites: readonly StorySite[],
): Registration | undefined {
  const start = parseModule(code, form)?.program.body[0]?.start;
  if (typeof start !== "number") return;
  const helper = uniqueName(code, "__moklyMoved");
  const args = [form.siteName, sites, form.file].map((value) =>
    JSON.stringify(value),
  );
  return {
    start,
    text: `;import {moklyStory as ${helper}} from "react/jsx-dev-runtime";${helper}.jsxSites.add(${args.join(",")});`,
  };
}
