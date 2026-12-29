import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import { bindingNames } from "./binding-names.js";
import { ExportNameCache } from "./export-name-cache.js";
import type { ExportParserMode, ExportProgram } from "./export-name-cache.js";
import type { ViteCompiledExports } from "./vite-compiled-exports.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

interface ModuleExports {
  /** The exports that the module binds itself. */
  declared: readonly string[];
  /** The named exports that give a value of another module. */
  forwarded: readonly string[];
}

/** The mark before each cached name, because an export can have any name. */
const marks = { declared: "=", forwarded: ">" };

const cache = new ExportNameCache(undefined, undefined, (program) => {
  const declared = new Set(declaredNames(program));
  return [
    ...[...declared].map((name) => marks.declared + name),
    ...exportedNames(program)
      .filter((name) => !declared.has(name))
      .map((name) => marks.forwarded + name),
  ];
});

export function moduleExports(
  code: string,
  mode: ExportParserMode,
): ModuleExports {
  const names = cache.names(code, mode);
  const marked = (mark: string) =>
    names.flatMap((name) => (name.startsWith(mark) ? [name.slice(1)] : []));
  return {
    declared: marked(marks.declared),
    forwarded: marked(marks.forwarded),
  };
}

/**
 * The exports that each module of a recipe binds itself, by module ID. The
 * authored file decides about each name that it exports, because a plugin can
 * move the code of an export to another module or change its declaration. The
 * compiled code gives the other names, when several graphs need them.
 */
export function viteDeclaringExports(
  recipe: Pick<ViteRecipe, "modules">,
  input: Pick<ViteInputs, "files">,
  compiled: Pick<ViteCompiledExports, "get"> | undefined,
) {
  const modules = new Map<string, readonly string[]>();
  for (const { result } of recipe.modules) {
    if (!("id" in result) || modules.has(result.id)) continue;
    const { declared, forwarded } = authoredExports(result.id, input);
    const known = new Set([...declared, ...forwarded]);
    modules.set(result.id, [
      ...declared,
      ...(compiled?.get(result.id) ?? []).filter((name) => !known.has(name)),
    ]);
  }
  return Object.fromEntries(
    [...modules].flatMap(([id, names]) =>
      names.length ? [[id, [...names]]] : [],
    ),
  );
}

function authoredExports(
  id: string,
  { files }: Pick<ViteInputs, "files">,
): ModuleExports {
  const file = viteFile(id);
  const bytes =
    file && /\.[cm]?[jt]sx?$/.test(file) ? files.get(file) : undefined;
  if (file && bytes)
    try {
      return moduleExports(
        Buffer.from(bytes).toString("utf8"),
        /\.[cm]?ts$/.test(file) ? "typescript" : "tsx",
      );
    } catch {
      // Vite plugins can compile syntax the export parser does not read.
    }
  return { declared: [], forwarded: [] };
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

/** The name of each export of a program, except the names of an `export *`. */
function exportedNames({ body }: ExportProgram): string[] {
  const names: string[] = [];
  for (const node of body) {
    if (node.type === "ExportDefaultDeclaration") names.push("default");
    if (node.type !== "ExportNamedDeclaration") continue;
    for (const { exported } of node.specifiers)
      names.push(
        exported.type === "Identifier" ? exported.name : exported.value,
      );
    if (node.declaration?.type === "VariableDeclaration")
      for (const { id } of node.declaration.declarations)
        bindingNames(id, names);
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
