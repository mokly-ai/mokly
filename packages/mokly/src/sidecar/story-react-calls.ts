import type { Expression, Node, Program } from "@babel/types";

import { runtimeExpression } from "./story-body-values.js";

const elementCalls = new Set([
  "createElement",
  "cloneElement",
  "jsx",
  "jsxs",
  "jsxDEV",
]);

const reactModule = (source: string) => /^react(?:$|\/)/u.test(source);
const hookName = (name: string) => /^use[A-Z]/u.test(name);

function keyName(key: Node): string | undefined {
  if (key.type === "Identifier") return key.name;
  if (key.type === "StringLiteral") return key.value;
}

function requiredModule(value: Node | null | undefined): string | undefined {
  if (
    value?.type === "CallExpression" &&
    value.callee.type === "Identifier" &&
    value.callee.name === "require" &&
    value.arguments[0]?.type === "StringLiteral"
  )
    return value.arguments[0].value;
}

/**
 * The calls of a module that only code for React makes. Only names that the
 * module imports or defines at its top level count, so that `app.useTheme()` or
 * a local `createElement` in the text of an inline script is none.
 */
export class ReactCalls {
  private readonly react = new Set<string>();
  private readonly names = new Set<string>();

  constructor({ body }: Program) {
    for (const statement of body) {
      if (statement.type === "ImportDeclaration") {
        const source = statement.source.value;
        for (const specifier of statement.specifiers) {
          const { name } = specifier.local;
          if (specifier.type === "ImportSpecifier")
            this.add(name, keyName(specifier.imported), source);
          else if (reactModule(source)) this.react.add(name);
        }
        continue;
      }
      const node =
        statement.type === "ExportNamedDeclaration" ||
        statement.type === "ExportDefaultDeclaration"
          ? statement.declaration
          : statement;
      if (node?.type === "FunctionDeclaration" && node.id)
        this.add(node.id.name, node.id.name);
      if (node?.type !== "VariableDeclaration") continue;
      for (const { id, init } of node.declarations) {
        const source = requiredModule(init);
        if (id.type === "Identifier") {
          if (source && reactModule(source)) this.react.add(id.name);
          else this.add(id.name, id.name);
        } else if (id.type === "ObjectPattern" && source)
          for (const property of id.properties)
            if (
              property.type === "ObjectProperty" &&
              property.value.type === "Identifier"
            )
              this.add(property.value.name, keyName(property.key), source);
      }
    }
  }

  private add(local: string, name: string | undefined, source?: string): void {
    if (
      name &&
      (hookName(name) ||
        (source && elementCalls.has(name)) ||
        (source && reactModule(source) && name === "use"))
    )
      this.names.add(local);
  }

  /** The top-level name that makes the callee a React call, when no scope inside hides it. */
  find(value: Node): string | undefined {
    const callee = runtimeExpression(value as Expression);
    if (callee.type === "Identifier")
      return this.names.has(callee.name) ? callee.name : undefined;
    if (
      callee.type !== "MemberExpression" ||
      callee.object.type !== "Identifier" ||
      !this.react.has(callee.object.name) ||
      (callee.computed && callee.property.type !== "StringLiteral")
    )
      return;
    const name = keyName(callee.property);
    if (name && (hookName(name) || name === "use" || elementCalls.has(name)))
      return callee.object.name;
  }
}
