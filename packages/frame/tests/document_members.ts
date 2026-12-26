const prototypes = new WeakSet<object>();

/**
 * Give a document these members on a prototype of its own. A page can hide a
 * member on the document itself, so the frame code reads the prototype.
 */
export function withMembers<T extends object>(doc: T, members: object): T {
  let prototype = Object.getPrototypeOf(doc) as object;
  if (!prototypes.has(prototype)) {
    prototype = Object.create(prototype) as object;
    prototypes.add(prototype);
    Object.setPrototypeOf(doc, prototype);
  }
  Object.defineProperties(prototype, Object.getOwnPropertyDescriptors(members));
  return doc;
}

/** A double of a document with only these members. */
export const documentDouble = (members: object): Document =>
  withMembers({}, members) as Document;
