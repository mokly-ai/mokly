import type {
  ArrowFunctionExpression,
  ClassExpression,
  Expression,
  FunctionExpression,
} from "@babel/types";

type Literal = ArrowFunctionExpression | FunctionExpression;

type ComponentValue =
  | { kind: "function"; node: Literal; anonymous: boolean }
  | { kind: "class"; node: ClassExpression; anonymous: boolean }
  | { kind: "binding"; node: Expression };

export function runtimeExpression(value: Expression): Expression {
  while (
    value.type === "TSAsExpression" ||
    value.type === "TSSatisfiesExpression" ||
    value.type === "TSNonNullExpression" ||
    value.type === "TSTypeAssertion"
  )
    value = value.expression;
  return value;
}

function componentLiteral(value: Expression): Literal | undefined {
  const node = runtimeExpression(value);
  if (node.type === "ArrowFunctionExpression") return node;
  if (node.type === "FunctionExpression" && !node.generator) return node;
  if (
    node.type !== "CallExpression" ||
    node.callee.type === "V8IntrinsicIdentifier"
  )
    return;
  const callee = runtimeExpression(node.callee);
  const name =
    callee.type === "Identifier"
      ? callee.name
      : callee.type === "MemberExpression" &&
          callee.property.type === "Identifier"
        ? callee.property.name
        : undefined;
  const first = node.arguments[0];
  if (
    (name === "memo" || name === "forwardRef") &&
    first &&
    first.type !== "SpreadElement" &&
    first.type !== "ArgumentPlaceholder"
  )
    return componentLiteral(first);
}

/** Classify one authored definition after removing TypeScript-only syntax. */
export function componentValue(value: Expression): ComponentValue | undefined {
  const node = runtimeExpression(value);
  const literal = componentLiteral(node);
  if (literal)
    return {
      kind: "function",
      node: literal,
      anonymous:
        node === literal &&
        (literal.type === "ArrowFunctionExpression" || !literal.id),
    };
  if (node.type === "ClassExpression")
    return { kind: "class", node, anonymous: !node.id };
  if (
    node.type === "CallExpression" ||
    node.type === "OptionalCallExpression" ||
    node.type === "TaggedTemplateExpression"
  )
    return { kind: "binding", node };
}
