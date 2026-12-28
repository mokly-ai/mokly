import traverseModule from "@babel/traverse";
import type { JSXOpeningElement } from "@babel/types";

import {
  parseModule,
  registeredEdits,
  uniqueName,
  type ModuleForm,
} from "./module-edits.js";
import { StoryBodyEdits, type EditedModule } from "./story-body-edits.js";
import { spreadKeys } from "./story-spread-keys.js";

const traverse = traverseModule.default;

/** The start of a tag whose attributes, up to a `key`, hold no spread. */
const plainTag = String.raw`(?<!//.*)<[\w.$:-]+(?:\s+[\w:-]+(?:=(?:"[^"]*"|'[^']*'|\{[^{}"'\x60/]*\}))?)*`;
const possibleKey = new RegExp(
  String.raw`\bkey(?<!${plainTag}\s+key)\s*(?:=(?![=>])|/[*/])`,
  "gu",
);

/** Whether the text can hold a `key` attribute after a spread. It spares the other modules a parse. */
function mayHoldSpreadKeys(source: string): boolean {
  const spread = source.indexOf("...");
  if (spread < 0) return false;
  possibleKey.lastIndex = spread;
  return possibleKey.test(source);
}

/** The expression of a tag that can name a wrapper. HTML and namespaced tags have none. */
function componentType(name: JSXOpeningElement["name"]): string | undefined {
  if (name.type === "JSXMemberExpression")
    return `${name.object.type === "JSXIdentifier" ? name.object.name : componentType(name.object)}.${name.property.name}`;
  if (name.type === "JSXIdentifier" && !/^[a-z]|-/u.test(name.name))
    return name.name;
}

/**
 * Without stories files, only wrappers need the key and the call site of an
 * element that its compiler sends to `createElement`. So the element stays such
 * a call, and a wrapper takes both from its props.
 */
export function transformSpreadKeys(
  source: string,
  form: ModuleForm,
): EditedModule | undefined {
  if (!form.jsx || !mayHoldSpreadKeys(source)) return;
  const ast = parseModule(source, form);
  if (!ast) return;
  const helper = uniqueName(source, "__moklyStory");
  const site = uniqueName(source, "__moklySite");
  const keys = `${helper}.wrapperKeys`;
  const edits = new StoryBodyEdits(source, ast.tokens ?? []);
  traverse(ast, {
    noScope: true,
    JSXOpeningElement({ node }) {
      const type = componentType(node.name);
      const attributes = type ? spreadKeys(node) : [];
      if (!type || !attributes.length) return;
      const { line, column } = node.loc!.start;
      const location = `${site}(${line},${column + 1})`;
      for (const { name, value } of attributes) {
        const assign = edits.token("=", name.end!, value!.start!);
        edits.replace(name.start!, name.end!, `{...${keys}.props(${type},`);
        edits.replace(assign.start, assign.end, "(");
        const close = `),${location})} key={${keys}.key()}`;
        if (value!.type === "StringLiteral") {
          const text = JSON.stringify(value!.value) + close;
          edits.replace(value!.start!, value!.end!, text);
        } else {
          edits.replace(value!.start!, value!.start! + 1, "");
          edits.replace(value!.end! - 1, value!.end!, close);
        }
      }
      for (const attribute of node.attributes) {
        if (
          attribute.type !== "JSXSpreadAttribute" ||
          attribute.start! < attributes[0]!.start!
        )
          continue;
        const { start, end } = attribute.argument;
        edits.insert(start!, `${keys}.spread(${type},(`);
        edits.insert(end!, "))");
      }
    },
  });
  if (!edits.changed) return;
  return registeredEdits(source, edits, ast.program, form, {
    helper,
    importFirst: true,
    tail: `function ${site}(lineNumber,columnNumber){return {fileName:${JSON.stringify(form.file)},lineNumber,columnNumber};}\n`,
  });
}
