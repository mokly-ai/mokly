import type {
  ArrowFunctionExpression,
  Expression,
  Function as FunctionNode,
  FunctionDeclaration,
  FunctionExpression,
  Node,
  Program,
} from "@babel/types";

import type { StoryBodyEdits } from "./story-body-edits.js";
import { instrumentFunction } from "./story-body-functions.js";
import { runtimeExpression } from "./story-body-values.js";
import { ReactCalls } from "./story-react-calls.js";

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
  /** React Compiler gets the body, and it rejects a `this` in it. */
  compiled: boolean;
}

function hasDirective({ body }: FunctionNode, text: string): boolean {
  return (
    body.type === "BlockStatement" &&
    body.directives.some(({ value }) => value.value === text)
  );
}

/** A call that keeps its function arguments for itself, such as `items.map()` or `useMemo()`. */
function keepsCallbacks(value: Node): boolean {
  const callee = runtimeExpression(value as Expression);
  if (callee.type === "Identifier") return /^use[A-Z]/u.test(callee.name);
  return (
    (callee.type === "MemberExpression" ||
      callee.type === "OptionalMemberExpression") &&
    callee.property.type === "Identifier" &&
    /^(?:map|flatMap|forEach|filter|find|reduce|sort|use[A-Z].*)$/u.test(
      callee.property.name,
    )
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
    case "JSXExpressionContainer":
      return;
    case "CallExpression":
    case "OptionalCallExpression":
    case "NewExpression":
      return parent.callee === value.node || keepsCallbacks(parent.callee)
        ? undefined
        : { name: undefined };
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
      // The edits must add no line break.
      return name === undefined || /^__proto__$|[\u2028\u2029]/u.test(name)
        ? undefined
        : { name };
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
  private readonly calls: ReactCalls;
  private readonly sloppy: boolean;

  constructor(program: Program) {
    this.calls = new ReactCalls(program);
    this.sloppy = program.sourceType === "script";
  }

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
    if (this.calls.has(callee)) this.renders();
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
    // The hook would change the kind of an async function, and the `this` of a
    // strict function in a module that is not strict.
    const compiled = this.open.at(-1)?.compiled ?? false;
    if (
      compiled ||
      node.generator ||
      node.async ||
      (this.sloppy && hasDirective(node, "use strict"))
    )
      created = undefined;
    this.open.push({
      created,
      component: false,
      compiled: compiled || hasDirective(node, "use memo"),
    });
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
      // The space keeps the call apart from a keyword, as in `return()=>null`.
      instrumentFunction(edits, node, `${self}.type`, helper, {
        open: ` ${helper}.created((${self})=>${name === undefined ? "" : `({[${key}]:`}`,
        close: name === undefined ? ")" : `})[${key}])`,
      });
    }
    return marks;
  }
}
