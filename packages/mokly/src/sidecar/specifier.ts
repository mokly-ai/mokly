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

/** An import that ends in a slash or a dot segment skips the files beside its folder. */
export function namesFolder(name: string): boolean {
  return /(?:^|\/)\.{0,2}$/.test(name);
}
