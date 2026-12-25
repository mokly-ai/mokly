import type {
  ArrowFunctionExpression,
  Expression,
  Function as FunctionNode,
  FunctionDeclaration,
  FunctionExpression,
  Node,
  Program,
} from "@babel/types";

import { bindingNames } from "./binding-names.js";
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
  parent: OpenFunction | undefined;
  /** The names that its parameters and its body declare. */
  names: string[];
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
  while (
    place &&
    (place.node.type === "TSInstantiationExpression" ||
      runtimeExpression(place.node as Expression) !== place.node)
  ) {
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
  private readonly found: OpenFunction[] = [];
  private readonly reactCalls: { name: string; from: OpenFunction }[] = [];
  private hooked = false;
  private readonly calls: ReactCalls;
  private readonly sloppy: boolean;

  constructor(
    program: Program,
    private readonly source: string,
  ) {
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
    const name = this.calls.find(callee);
    const from = this.open.at(-1);
    if (name && from) this.reactCalls.push({ name, from });
  }

  declares(binding: Node | null | undefined): void {
    const current = this.open.at(-1);
    if (binding && current) bindingNames(binding, current.names);
  }

  enter(path: Place & { node: FunctionNode }): void {
    const { node } = path;
    let created: OpenFunction["created"];
    if (node.type === "FunctionDeclaration") this.declares(node.id);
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
    // The hook would change the kind of an async function. In a module that is
    // not strict, it would change the `this` of a strict function and the
    // function that `arguments` holds.
    const parent = this.open.at(-1);
    const compiled = parent?.compiled ?? false;
    if (
      compiled ||
      node.generator ||
      node.async ||
      (this.sloppy &&
        (hasDirective(node, "use strict") ||
          /\barguments\b/u.test(this.source.slice(node.start!, node.end!))))
    )
      created = undefined;
    this.open.push({
      created,
      component: false,
      parent,
      names: [],
      compiled: compiled || hasDirective(node, "use memo"),
    });
    if (node.type === "FunctionExpression") this.declares(node.id);
    for (const param of node.params) this.declares(param);
  }

  exit(): void {
    const current = this.open.pop()!;
    if (current.component) this.renders();
    this.found.push(current);
  }

  /** A call counts for the functions around it, unless one of them declares its name. */
  private countReactCalls(): void {
    for (const { name, from } of this.reactCalls) {
      const around: OpenFunction[] = [];
      for (let at: typeof from | undefined = from; at; at = at.parent)
        around.push(at);
      if (around.some(({ names }) => names.includes(name))) continue;
      for (const at of around) at.component = true;
    }
  }

  /** Give each function that `taken` lacks the hook, and return the marks for the module start. */
  instrument(
    edits: StoryBodyEdits,
    helper: string,
    taken: ReadonlySet<Node>,
  ): string {
    let marks = "";
    let count = 0;
    this.countReactCalls();
    for (const { created, component } of this.found) {
      if (!created || !component) continue;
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
