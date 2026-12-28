const prototypes = new WeakSet<object>();

/**
 * Give a document or another node these members on a prototype of its own. A
 * page can hide a member on the node itself, so the frame code and the viewer
 * read the prototype.
 */
export function withMembers<T extends object>(node: T, members: object): T {
  let prototype = Object.getPrototypeOf(node) as object;
  if (!prototypes.has(prototype)) {
    prototype = Object.create(prototype) as object;
    prototypes.add(prototype);
    Object.setPrototypeOf(node, prototype);
  }
  Object.defineProperties(prototype, Object.getOwnPropertyDescriptors(members));
  return node;
}

/** A double of a document with only these members. */
export const documentDouble = (members: object): Document =>
  withMembers({}, members) as Document;
