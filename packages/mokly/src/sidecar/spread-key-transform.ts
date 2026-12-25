import traverseModule from "@babel/traverse";

import {
  parseModule,
  registeredEdits,
  uniqueName,
  type ModuleForm,
} from "./module-edits.js";
import { StoryBodyEdits, type EditedModule } from "./story-body-edits.js";
import { passSpreadKeys } from "./story-spread-keys.js";

const traverse = traverseModule.default;

/** The start of a tag whose attributes, up to a `key`, hold no spread. */
const plainTag = String.raw`(?<!//.*)<[\w.$:-]+(?:\s+[\w:-]+(?:=(?:"[^"]*"|\{[^{}]*\}))?)*`;
const possibleKey = new RegExp(
  String.raw`\bkey(?<!(?:${plainTag}|\b(?:const|let|var))\s+key)\s*(?:=(?![=>])|/[*/])`,
  "gu",
);

/** Whether the text can hold a `key` attribute after a spread. It spares the other modules a parse. */
function mayPassSpreadKeys(source: string): boolean {
  const spread = source.indexOf("...");
  if (spread < 0) return false;
  possibleKey.lastIndex = spread;
  return possibleKey.test(source);
}

/** Send JSX with a key after a spread to the JSX shim, in a module without story hooks. */
export function transformSpreadKeys(
  source: string,
  file: string,
  form: ModuleForm,
): EditedModule | undefined {
  if (!form.jsx || !mayPassSpreadKeys(source)) return;
  const ast = parseModule(source, form);
  if (!ast) return;
  const edits = new StoryBodyEdits(source, ast.tokens ?? []);
  traverse(ast, {
    noScope: true,
    JSXOpeningElement({ node }) {
      passSpreadKeys(edits, node);
    },
  });
  if (!edits.changed) return;
  return registeredEdits(source, edits, ast.program, file, form, {
    helper: uniqueName(source, "__moklyStory"),
  });
}
