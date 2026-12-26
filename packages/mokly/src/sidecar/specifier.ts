import path from "node:path";

/** A package specifier: not relative, absolute, a subpath import, or a URL. */
export function bareSpecifier(name: string): boolean {
  return !/^(\.|\/|#|[a-z]+:)/i.test(name);
}

/** The package that a bare specifier names: `name`, or `@scope/name`. */
export function packageName(specifier: string): string {
  return specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");
}

/** The package that a source names, or nothing for a path or an invalid name. */
export function namedPackage(source: string): string | undefined {
  if (!bareSpecifier(source) || path.isAbsolute(source)) return;
  const name = packageName(source.split(/[?#]/, 1)[0]!);
  if (
    !name ||
    name.includes("\\") ||
    (name.startsWith("@") && !/^@[^/]+\/[^/]+$/.test(name)) ||
    name.split("/").some((part) => part === "." || part === "..")
  )
    return;
  return name;
}

/** The start of the suffix that esbuild drops from a specifier without a file of the whole name. */
export function suffixStart(specifier: string): number {
  const start = specifier.search(/[?#]/);
  return start > 0 ? start : specifier.length;
}

/** The specifier of a resolved import without the suffix that esbuild dropped from it. */
export function withoutSuffix(specifier: string, suffix: string): string {
  return suffix && specifier.endsWith(suffix)
    ? specifier.slice(0, -suffix.length)
    : specifier;
}
