/** Add the names that a declaration target or a parameter binds. */
export function bindingNames(node: { type: string }, names: string[]): void {
  if (
    node.type === "Identifier" &&
    "name" in node &&
    typeof node.name === "string"
  )
    names.push(node.name);
  else if (
    node.type === "AssignmentPattern" &&
    "left" in node &&
    syntaxNode(node.left)
  )
    bindingNames(node.left, names);
  else if (
    node.type === "RestElement" &&
    "argument" in node &&
    syntaxNode(node.argument)
  )
    bindingNames(node.argument, names);
  else if (
    node.type === "ObjectProperty" &&
    "value" in node &&
    syntaxNode(node.value)
  )
    bindingNames(node.value, names);
  else if (
    node.type === "ObjectPattern" &&
    "properties" in node &&
    Array.isArray(node.properties)
  ) {
    for (const property of node.properties)
      if (syntaxNode(property)) bindingNames(property, names);
  } else if (
    node.type === "ArrayPattern" &&
    "elements" in node &&
    Array.isArray(node.elements)
  ) {
    for (const element of node.elements)
      if (syntaxNode(element)) bindingNames(element, names);
  }
}

export function syntaxNode(value: unknown): value is { type: string } {
  return (
    value !== null &&
    typeof value === "object" &&
    "type" in value &&
    typeof value.type === "string"
  );
}
