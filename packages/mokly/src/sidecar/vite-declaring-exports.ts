import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { bindingNames } from "./binding-names.js";
import { ExportNameCache } from "./export-name-cache.js";
import type { ExportParserMode, ExportProgram } from "./export-name-cache.js";
import type { ViteCompiledExports } from "./vite-compiled-exports.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

/** The name that stands for each value that a module exports from another module. */
export const forwarding = "*";

const cache = new ExportNameCache(undefined, undefined, (program) => {
  const names = declaredNames(program);
  return forwards(program, new Set(names)) ? [...names, forwarding] : names;
});

/** The exports that `code` binds itself, and `forwarding` when it re-exports a value. */
export function declaringExports(
  code: string,
  mode: ExportParserMode,
): readonly string[] {
  return cache.names(code, mode);
}

/** The exports that each module of a recipe binds itself, by module ID. */
export function viteDeclaringExports(
  recipe: Pick<ViteRecipe, "modules">,
  input: Pick<ViteInputs, "files">,
  compiled: Pick<ViteCompiledExports, "get">,
) {
  const modules = new Map<string, readonly string[]>();
  for (const { result } of recipe.modules) {
    if (!("id" in result) || modules.has(result.id)) continue;
    const { names, partial } = compiled.get(result.id) ?? {
      names: [],
      partial: false,
    };
    modules.set(
      result.id,
      partial
        ? [...new Set([...names, ...authoredExports(result.id, input)])]
        : names,
    );
  }
  return Object.fromEntries(
    [...modules].flatMap(([id, names]) =>
      names.length ? [[id, [...names]]] : [],
    ),
  );
}

/** A plugin can move the code of an export to a module that the file then re-exports. */
function authoredExports(
  id: string,
  { files }: Pick<ViteInputs, "files">,
): readonly string[] {
  const file = viteFile(id);
  const bytes =
    file && /\.[cm]?[jt]sx?$/.test(file) ? files.get(file) : undefined;
  if (!file || !bytes) return [];
  try {
    return declaringExports(
      Buffer.from(bytes).toString("utf8"),
      /\.[cm]?ts$/.test(file) ? "typescript" : "tsx",
    ).filter((name) => name !== forwarding);
  } catch {
    // Vite plugins can compile syntax the export parser does not read.
    return [];
  }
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

/** Whether a program exports a value that is not one of its `declared` exports. */
function forwards(
  { body }: ExportProgram,
  declared: ReadonlySet<string>,
): boolean {
  return body.some((node) => {
    if (node.type === "ExportAllDeclaration") return true;
    if (node.type === "ExportDefaultDeclaration")
      return !declared.has("default");
    if (node.type !== "ExportNamedDeclaration") return false;
    const names = node.specifiers.map(({ exported }) =>
      exported.type === "Identifier" ? exported.name : exported.value,
    );
    if (node.declaration?.type === "VariableDeclaration")
      for (const { id } of node.declaration.declarations)
        bindingNames(id, names);
    return names.some((name) => !declared.has(name));
  });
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
