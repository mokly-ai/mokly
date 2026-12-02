/** Validate one presentation loader's generation and document subtrees. */

/** Resolve and validate the one immutable generation owned by a loader. */
export function snapshotGeneration(
  value: string | URL,
  baseUrl: string | URL,
  failureCopy: string,
): URL {
  let generation: URL;
  let source: URL;
  try {
    generation = new URL(value);
    source = new URL(baseUrl);
  } catch {
    return unavailable(failureCopy);
  }
  if (
    !["http:", "https:"].includes(generation.protocol) ||
    generation.username ||
    generation.password ||
    generation.search ||
    generation.hash ||
    generation.origin !== source.origin ||
    !generation.pathname.endsWith("/")
  )
    return unavailable(failureCopy);
  return generation;
}

/** Accept only a non-root address beneath one configured document prefix. */
export function confinedDocument(
  value: string,
  generation: URL,
  prefixes: readonly URL[],
  failureCopy: string,
): URL {
  let document: URL;
  try {
    document = new URL(value);
  } catch {
    return unavailable(failureCopy);
  }
  if (
    document.origin !== generation.origin ||
    document.username ||
    document.password ||
    document.search ||
    document.hash ||
    !prefixes.some(
      (prefix) =>
        document.pathname.startsWith(prefix.pathname) &&
        document.pathname !== prefix.pathname,
    )
  )
    return unavailable(failureCopy);
  return document;
}

function unavailable(message: string): never {
  throw new Error(message);
}
