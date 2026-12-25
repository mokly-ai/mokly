import type {
  ArrowFunctionExpression,
  Expression,
  Function as FunctionNode,
  FunctionDeclaration,
  FunctionExpression,
  Node,
} from "@babel/types";

import type { StoryBodyEdits } from "./story-body-edits.js";
import { instrumentFunction } from "./story-body-functions.js";
import { runtimeExpression } from "./story-body-values.js";

type Literal = ArrowFunctionExpression | FunctionExpression;

/** The part of a traversal path that the names and the places of functions need. */
interface Place {
  node: Node;
  parentPath: Place | null;
}

interface CreatedLiteral {
  node: Literal;
  /** The name that JavaScript gives the function from its place. */
  name: string | undefined;
}

interface CreatedDeclaration {
  node: FunctionDeclaration;
  /** Where the declarations of its block start, or nothing for a module. */
  block: number | undefined;
}

interface OpenFunction {
  created: CreatedLiteral | CreatedDeclaration | undefined;
  component: boolean;
}

/** A call that only code for React makes. `document.createElement` is none. */
function reactCall(value: Node): boolean {
  const callee = runtimeExpression(value as Expression);
  const member = callee.type === "MemberExpression" ? callee : undefined;
  const name = member?.property ?? callee;
  if (name.type !== "Identifier") return false;
  if (/^use[A-Z]/u.test(name.name)) return true;
  const { object } = member ?? {};
  return (
    (!object || (object.type === "Identifier" && object.name === "React")) &&
    /^(?:use|createElement|cloneElement|_?jsx(?:s|DEV)?)$/u.test(name.name)
  );
}

function blockStart(path: Place): number | undefined | false {
  let block = path.parentPath?.node;
  if (block?.type === "ExportNamedDeclaration")
    block = path.parentPath?.parentPath?.node;
  if (block?.type === "Program") return;
  if (block?.type === "BlockStatement")
    return block.directives.at(-1)?.end ?? block.start! + 1;
  if (block?.type === "TSModuleBlock") return block.start! + 1;
  return false;
}

/** The name that a literal gets from its place. Nothing when no caller can get it as a component. */
function placedName(path: Place): { name: string | undefined } | undefined {
  let value = path;
  let place = path.parentPath;
  while (place && runtimeExpression(place.node as Expression) !== place.node) {
    value = place;
    place = place.parentPath;
  }
  const parent = place?.node;
  if (!parent) return;
  const named = (target: Node) => ({
    name: target.type === "Identifier" ? target.name : undefined,
  });
  switch (parent.type) {
    case "ClassProperty":
    case "ClassPrivateProperty":
    case "ClassAccessorProperty":
    case "ClassDeclaration":
    case "ClassExpression":
    case "TaggedTemplateExpression":
    case "MemberExpression":
    case "OptionalMemberExpression":
      return;
    case "CallExpression":
    case "OptionalCallExpression":
    case "NewExpression":
      return parent.callee === value.node ? undefined : { name: undefined };
    case "VariableDeclarator":
      return named(parent.id);
    case "AssignmentExpression":
    case "AssignmentPattern":
      return named(parent.left);
    case "ObjectProperty": {
      if (parent.computed || parent.value !== value.node) return;
      const { key } = parent;
      const name =
        key.type === "Identifier"
          ? key.name
          : key.type === "StringLiteral" || key.type === "NumericLiteral"
            ? String(key.value)
            : undefined;
      return name === undefined || name === "__proto__" ? undefined : { name };
    }
    default:
      return { name: undefined };
  }
}

/** Find the functions of a module that can render as a component, wherever it creates them. */
export class CreatedFunctions {
  private readonly open: OpenFunction[] = [];
  private readonly found: (CreatedLiteral | CreatedDeclaration)[] = [];
  private hooked = false;

  /** `instrument` gave a function the hook. */
  get any(): boolean {
    return this.hooked;
  }

  /** The function around the current node creates or reads React content. */
  readonly renders = (): void => {
    const current = this.open.at(-1);
    if (current) current.component = true;
  };

  call(callee: Node): void {
    if (reactCall(callee)) this.renders();
  }

  enter(path: Place & { node: FunctionNode }): void {
    const { node } = path;
    let created: OpenFunction["created"];
    if (node.type === "FunctionDeclaration") {
      const block = blockStart(path);
      if (node.id && block !== false) created = { node, block };
    } else if (
      node.type === "FunctionExpression" ||
      node.type === "ArrowFunctionExpression"
    ) {
      const place = placedName(path);
      if (place)
        created = {
          node,
          name:
            node.type === "FunctionExpression" && node.id
              ? undefined
              : place.name,
        };
    }
    if (node.generator) created = undefined;
    this.open.push({ created, component: false });
  }

  exit(): void {
    const { created, component } = this.open.pop()!;
    if (!component) return;
    this.renders();
    if (created) this.found.push(created);
  }

  /** Give each function that `taken` lacks the hook, and return the marks for the module start. */
  instrument(
    edits: StoryBodyEdits,
    helper: string,
    taken: ReadonlySet<Node>,
  ): string {
    let marks = "";
    let count = 0;
    for (const created of this.found) {
      const { node } = created;
      if (taken.has(node)) continue;
      this.hooked = true;
      if (node.type === "FunctionDeclaration") {
        const { name } = node.id!;
        const { block } = created as CreatedDeclaration;
        const self = `${helper}Created${count++}`;
        const mark = `${self}=${helper}.created(()=>${name});`;
        instrumentFunction(edits, node, self, helper);
        // A circular import can call a function of the module before it starts.
        if (block === undefined) marks += `;var ${mark}`;
        else edits.insert(block, `;const ${mark}`);
        continue;
      }
      const self = `${helper}Self`;
      const { name } = created as CreatedLiteral;
      const key = JSON.stringify(name);
      instrumentFunction(edits, node, `${self}.type`, helper, {
        open: `${helper}.created((${self})=>${name === undefined ? "" : `({[${key}]:`}`,
        close: name === undefined ? ")" : `})[${key}])`,
      });
    }
    return marks;
  }
}
