import traverseModule from "@babel/traverse";
import type { Node, Program } from "@babel/types";

import {
  parseModule,
  registeredEdits,
  uniqueName,
  type ModuleForm,
} from "./module-edits.js";
import { StoryBodyEdits, type EditedModule } from "./story-body-edits.js";
import { instrumentClass, instrumentFunction } from "./story-body-functions.js";
import { componentValue, runtimeExpression } from "./story-body-values.js";
import { CreatedFunctions } from "./story-created-functions.js";
import { passSpreadKeys } from "./story-spread-keys.js";

const traverse = traverseModule.default;

const componentName = (name: string) => /^[A-Z]/u.test(name);

function exportedComponents({ body }: Program): Set<string> {
  const names = new Set<string>();
  for (const node of body) {
    if (node.type === "ExportDefaultDeclaration") {
      const value = node.declaration;
      if (
        value.type === "FunctionDeclaration" ||
        value.type === "ClassDeclaration"
      ) {
        if (value.id) names.add(value.id.name);
      } else if (value.type !== "TSDeclareFunction") {
        const expression = runtimeExpression(value);
        if (expression.type === "Identifier") names.add(expression.name);
      }
    }
    if (
      node.type !== "ExportNamedDeclaration" ||
      node.source ||
      node.exportKind === "type"
    )
      continue;
    for (const specifier of node.specifiers) {
      if (
        specifier.type !== "ExportSpecifier" ||
        specifier.exportKind === "type"
      )
        continue;
      const name =
        specifier.exported.type === "Identifier"
          ? specifier.exported.name
          : specifier.exported.value;
      if (name === "default" || componentName(name))
        names.add(specifier.local.name);
    }
  }
  return names;
}

/** Compile definition-site hooks while leaving the original component bindings in place. */
export function transformStoryBodies(
  source: string,
  form: ModuleForm,
): EditedModule | undefined {
  const ast = parseModule(source, form);
  if (!ast) return;
  const { file } = form;
  const { program } = ast;
  const names = exportedComponents(program);
  const include = (name: string) => componentName(name) || names.has(name);
  const helper = uniqueName(source, "__moklyStory");
  const defaultName = uniqueName(source, "__moklyDefault");
  const edits = new StoryBodyEdits(source, ast.tokens ?? []);
  const created = new CreatedFunctions(program, source);
  const taken = new Set<Node>();
  const instrument = (
    node: Parameters<typeof instrumentFunction>[1],
    self: string,
  ) => {
    taken.add(node);
    instrumentFunction(edits, node, self, helper);
  };
  traverse(ast, {
    noScope: true,
    Function: {
      enter: (path) => created.enter(path),
      exit: () => created.exit(),
    },
    CallExpression: ({ node }) => created.call(node.callee),
    VariableDeclarator: ({ node }) => created.declares(node.id),
    CatchClause: ({ node }) => created.declares(node.param),
    JSXElement: created.renders,
    JSXFragment: created.renders,
    TSModuleDeclaration(path) {
      if (path.node.declare) path.skip();
    },
    Class({ node }) {
      if (node.type === "ClassDeclaration") created.declares(node.id);
      const base = node.superClass;
      if (!base || (node.type === "ClassDeclaration" && node.declare)) return;
      edits.insert(base.start!, `${helper}.classBase((`);
      edits.insert(base.end!, "))");
    },
    JSXOpeningElement({ node }) {
      passSpreadKeys(edits, node);
    },
  });
  const declarations: string[] = [];
  const captures: string[] = [];
  const mutable = new Set<string>();
  const location = (name: string) =>
    `${JSON.stringify(file)},${JSON.stringify(name)}`;
  const mark = (
    name: string,
    binding = name,
    restoreName = false,
    offset?: number,
  ) => {
    const args = [name, location(binding)];
    if (restoreName || offset !== undefined)
      args.push(restoreName ? '"default"' : "void 0");
    if (offset !== undefined) args.push(String(offset));
    return `;${helper}.mark(${args.join(",")});`;
  };

  const instrumentValue = (
    value: NonNullable<ReturnType<typeof componentValue>>,
    name: string,
    end: number,
    binding = name,
  ) => {
    const offset = mutable.has(name) ? value.node.start! : undefined;
    if (value.kind === "binding") {
      edits.insert(value.node.start!, `${helper}.binding(`);
      const args = offset === undefined ? "" : `,${offset}`;
      edits.insert(value.node.end!, `,${location(binding)}${args})`);
      return;
    }
    let save = "";
    if (value.kind === "class") {
      instrumentClass(edits, value.node, helper);
    } else if (offset !== undefined) {
      const captured = uniqueName(source, `${helper}Binding${captures.length}`);
      captures.push(captured);
      instrument(value.node, `${captured}??${name}`);
      save = `;${captured}=${name};`;
    } else {
      instrument(value.node, name);
    }
    edits.insert(
      end,
      save +
        mark(name, binding, binding === "default" && value.anonymous, offset),
    );
  };
  const statements = program.body.map((statement) => ({
    statement,
    node:
      statement.type === "ExportDefaultDeclaration" ||
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement,
  }));
  for (const { node } of statements)
    if (
      node?.type === "VariableDeclaration" &&
      !node.declare &&
      (node.kind === "let" || node.kind === "var")
    )
      for (const { id } of node.declarations)
        if (id.type === "Identifier" && include(id.name)) mutable.add(id.name);

  for (const { statement, node } of statements) {
    const defaultExport = statement.type === "ExportDefaultDeclaration";
    if (!node || ("declare" in node && node.declare)) continue;
    if (node.type === "FunctionDeclaration") {
      if (node.generator) continue;
      const name = node.id?.name ?? defaultName;
      if (!defaultExport && !include(name)) continue;
      if (!node.id)
        edits.insert(
          edits.token("function", node.start!, node.body.start!).end,
          ` ${name}`,
        );
      instrument(node, name);
      declarations.push(mark(name, defaultExport ? "default" : name, !node.id));
    } else if (node.type === "ClassDeclaration") {
      const name = node.id?.name ?? defaultName;
      if (!defaultExport && !include(name)) continue;
      instrumentClass(edits, node, helper);
      if (!node.id)
        edits.insert(
          edits.token("class", node.start!, node.body.start!).end,
          ` ${name}`,
        );
      edits.insert(
        statement.end!,
        mark(name, defaultExport ? "default" : name, !node.id),
      );
    } else if (node.type === "VariableDeclaration") {
      for (const { id, init } of node.declarations) {
        if (id.type !== "Identifier" || !init || !include(id.name)) continue;
        const value = componentValue(init);
        if (value) instrumentValue(value, id.name, statement.end!);
      }
    } else if (node.type === "ExpressionStatement") {
      const { expression } = node;
      if (
        expression.type === "AssignmentExpression" &&
        expression.operator === "=" &&
        expression.left.type === "Identifier" &&
        mutable.has(expression.left.name)
      ) {
        const value = componentValue(expression.right);
        if (value) instrumentValue(value, expression.left.name, statement.end!);
      }
    } else if (statement.type === "ExportDefaultDeclaration") {
      const expression = statement.declaration;
      if (
        expression.type === "ClassDeclaration" ||
        expression.type === "FunctionDeclaration" ||
        expression.type === "TSDeclareFunction"
      )
        continue;
      const value = componentValue(expression);
      if (!value) continue;
      const keyword = edits.token(
        "default",
        statement.start!,
        expression.start!,
      );
      edits.replace(
        statement.start!,
        statement.start! + "export".length,
        `const ${defaultName}`,
      );
      edits.replace(keyword.start, keyword.end, "=");
      instrumentValue(value, defaultName, statement.end!, "default");
      edits.insert(statement.end!, `;export default ${defaultName};`);
    }
  }
  const createdMarks = created.instrument(edits, helper, taken);
  if (!edits.changed) return;
  const captureBindings = captures.length ? `let ${captures.join(",")};` : "";
  return registeredEdits(source, edits, program, form, {
    helper,
    before: captureBindings,
    after: declarations.join("") + createdMarks,
    importFirst: created.any,
  });
}
