import { parse } from "@babel/parser";

import type { ExportProgram } from "./export-name-cache.js";
import { declaredNames } from "./vite-declaring-exports.js";

type Statement = ExportProgram["body"][number];
type Expression = Extract<
  Statement,
  { type: "ExportDefaultDeclaration" }
>["declaration"];

/** The module that gives a re-export, and the path from its exports to the value. */
export interface ForwardedExport {
  source: string;
  path: readonly string[];
}

export interface InstalledSyntax {
  declared: ReadonlySet<string>;
  forwarded: ReadonlyMap<string, ForwardedExport>;
  /** The modules of each `export *`, in source order. */
  stars: readonly string[];
}

/** Read the exports of an installed ES module. Another script gives no syntax. */
export function installedSyntax(source: string): InstalledSyntax | undefined {
  const { program } = parse(source, { sourceType: "unambiguous" });
  if (program.sourceType !== "module") return;
  const bindings = importedBindings(program);
  const forwarded = new Map<string, ForwardedExport>();
  const forward = (name: string, target: ForwardedExport | undefined) => {
    if (target) forwarded.set(name, target);
  };
  const stars: string[] = [];
  for (const node of program.body) {
    if (node.type === "ExportAllDeclaration") stars.push(node.source.value);
    else if (node.type === "ExportDefaultDeclaration")
      forward("default", referenced(node.declaration, bindings));
    else if (node.type === "ExportNamedDeclaration") {
      for (const item of node.specifiers) {
        if (item.type === "ExportNamespaceSpecifier" && node.source)
          forward(item.exported.name, { source: node.source.value, path: [] });
        if (item.type !== "ExportSpecifier") continue;
        // The name of an export from another module can be a string literal.
        const local = moduleName(item.local);
        forward(
          moduleName(item.exported),
          node.source
            ? { source: node.source.value, path: [local] }
            : bindings.get(local),
        );
      }
      if (node.declaration?.type === "VariableDeclaration")
        for (const { id } of node.declaration.declarations)
          for (const [name] of targets(id)) forward(name, bindings.get(name));
    }
  }
  return { declared: new Set(declaredNames(program)), forwarded, stars };
}

/** The imports of a module, and the constants that only name a part of one. */
function importedBindings({
  body,
}: ExportProgram): Map<string, ForwardedExport> {
  const bindings = new Map<string, ForwardedExport>();
  for (const node of body) {
    if (node.type !== "ImportDeclaration") continue;
    for (const item of node.specifiers)
      bindings.set(item.local.name, {
        source: node.source.value,
        path:
          item.type === "ImportSpecifier"
            ? [moduleName(item.imported)]
            : item.type === "ImportDefaultSpecifier"
              ? ["default"]
              : [],
      });
  }
  for (const node of body) {
    const declaration =
      node.type === "ExportNamedDeclaration" ? node.declaration : node;
    if (
      declaration?.type !== "VariableDeclaration" ||
      declaration.kind !== "const"
    )
      continue;
    for (const { id, init } of declaration.declarations) {
      const target = init && referenced(init, bindings);
      if (!target) continue;
      for (const [name, members] of targets(id))
        bindings.set(name, {
          ...target,
          path: [...target.path, ...members],
        });
    }
  }
  return bindings;
}

/** The names of a declaration target, each with its path in the declared value. */
function targets(node: { type: string }): [string, string[]][] {
  const target = node as Extract<
    Statement,
    { type: "VariableDeclaration" }
  >["declarations"][number]["id"];
  if (target.type === "Identifier") return [[target.name, []]];
  if (target.type !== "ObjectPattern") return [];
  return target.properties.flatMap((property): [string, string[]][] => {
    if (property.type !== "ObjectProperty") return [];
    const key = memberName(property.key, property.computed);
    return key === undefined
      ? []
      : targets(property.value).map(([name, members]) => [
          name,
          [key, ...members],
        ]);
  });
}

function referenced(
  node: Expression,
  bindings: ReadonlyMap<string, ForwardedExport>,
): ForwardedExport | undefined {
  if (node.type === "Identifier") return bindings.get(node.name);
  if (node.type !== "MemberExpression") return;
  const object = referenced(node.object, bindings);
  const member = memberName(node.property, node.computed);
  return object && member !== undefined
    ? { ...object, path: [...object.path, member] }
    : undefined;
}

function memberName(
  node: { type: string; name?: unknown; value?: unknown },
  computed: boolean,
): string | undefined {
  if (node.type === "StringLiteral" && typeof node.value === "string")
    return node.value;
  if (!computed && node.type === "Identifier" && typeof node.name === "string")
    return node.name;
}

function moduleName(
  node:
    | { type: "Identifier"; name: string }
    | { type: "StringLiteral"; value: string },
): string {
  return node.type === "Identifier" ? node.name : node.value;
}
