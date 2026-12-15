import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { ExportNameCache } from "./export-name-cache.js";
import type { ExportProgram } from "./export-name-cache.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

const cache = new ExportNameCache(undefined, undefined, declaredNames);

/** Record authored bindings independently of Vite's generated namespace getters. */
export function viteDeclaringExports(
  recipe: Pick<ViteRecipe, "modules">,
  input: ViteInputs,
) {
  const modules = new Map<string, readonly string[]>();
  for (const { result } of recipe.modules) {
    if (!("id" in result) || modules.has(result.id)) continue;
    const file = viteFile(result.id);
    if (!file || !/\.[cm]?[jt]sx?$/.test(file)) continue;
    const bytes = input.files.get(file);
    if (!bytes) continue;
    try {
      modules.set(
        result.id,
        cache.names(
          Buffer.from(bytes).toString("utf8"),
          /\.[cm]?ts$/.test(file) ? "typescript" : "tsx",
        ),
      );
    } catch {
      // Vite plugins can compile syntax the export parser does not read.
      modules.set(result.id, []);
    }
  }
  return Object.fromEntries(
    [...modules].flatMap(([id, names]) =>
      names.length ? [[id, [...names]]] : [],
    ),
  );
}

/** Distinguish local exports from both forms of a re-export. */
function declaredNames({ body }: ExportProgram): string[] {
  const forwarded = new Set(
    body.flatMap((node) =>
      node.type === "ImportDeclaration"
        ? node.specifiers.map(({ local }) => local.name)
        : node.type === "TSImportEqualsDeclaration"
          ? [node.id.name]
          : [],
    ),
  );
  for (const node of body) {
    const declaration =
      node.type === "ExportNamedDeclaration" ? node.declaration : node;
    if (
      declaration?.type !== "VariableDeclaration" ||
      declaration.kind !== "const"
    )
      continue;
    for (const { id, init } of declaration.declarations) {
      if (!init || !forwarded.has(referencedName(init) ?? "")) continue;
      const names: string[] = [];
      bindingNames(id, names);
      for (const name of names) forwarded.add(name);
    }
  }
  const names: string[] = [];
  for (const node of body) {
    if (node.type === "ExportDefaultDeclaration") {
      if (!forwarded.has(referencedName(node.declaration) ?? ""))
        names.push("default");
    } else if (
      node.type === "ExportNamedDeclaration" &&
      !node.source &&
      node.exportKind !== "type"
    ) {
      for (const item of node.specifiers) {
        if (
          item.type !== "ExportSpecifier" ||
          item.exportKind === "type" ||
          forwarded.has(item.local.name)
        )
          continue;
        names.push(
          item.exported.type === "Identifier"
            ? item.exported.name
            : item.exported.value,
        );
      }
      const declaration = node.declaration;
      if (declaration?.type === "VariableDeclaration") {
        const bindings: string[] = [];
        for (const { id } of declaration.declarations)
          bindingNames(id, bindings);
        names.push(...bindings.filter((name) => !forwarded.has(name)));
      } else if (
        declaration &&
        "id" in declaration &&
        declaration.id?.type === "Identifier"
      ) {
        names.push(declaration.id.name);
      }
    }
  }
  return names;
}

type Declaration = Extract<
  ExportProgram["body"][number],
  { type: "ExportDefaultDeclaration" }
>["declaration"];

function referencedName(node: Declaration): string | undefined {
  switch (node.type) {
    case "Identifier":
      return node.name;
    case "MemberExpression":
    case "OptionalMemberExpression":
      return referencedName(node.object);
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSTypeAssertion":
    case "TSNonNullExpression":
    case "ParenthesizedExpression":
      return referencedName(node.expression);
  }
}

function bindingNames(node: { type: string }, names: string[]): void {
  if (
    node.type === "Identifier" &&
    "name" in node &&
    typeof node.name === "string"
  )
    names.push(node.name);
  else if (
    node.type === "AssignmentPattern" &&
    "left" in node &&
    syntaxNode(node.left)
  )
    bindingNames(node.left, names);
  else if (
    node.type === "RestElement" &&
    "argument" in node &&
    syntaxNode(node.argument)
  )
    bindingNames(node.argument, names);
  else if (
    node.type === "ObjectProperty" &&
    "value" in node &&
    syntaxNode(node.value)
  )
    bindingNames(node.value, names);
  else if (
    node.type === "ObjectPattern" &&
    "properties" in node &&
    Array.isArray(node.properties)
  ) {
    for (const property of node.properties)
      if (syntaxNode(property)) bindingNames(property, names);
  } else if (
    node.type === "ArrayPattern" &&
    "elements" in node &&
    Array.isArray(node.elements)
  ) {
    for (const element of node.elements)
      if (syntaxNode(element)) bindingNames(element, names);
  }
}

function syntaxNode(value: unknown): value is { type: string } {
  return (
    value !== null &&
    typeof value === "object" &&
    "type" in value &&
    typeof value.type === "string"
  );
}
