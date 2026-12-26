import path from "node:path";

export function logical(root: string, file: string): string {
  if (path.sep === "/" && normalized(root) && normalized(file)) {
    if (root === "/") return file.slice(1);
    if (root === file) return "";
    if (file.startsWith(`${root}/`)) return file.slice(root.length + 1);
  }
  return path.relative(root, file).split(path.sep).join("/");
}

export function inside(root: string, file: string): boolean {
  if (path.sep === "/" && normalized(root) && normalized(file))
    return root === "/" || root === file || file.startsWith(`${root}/`);
  const relative = path.relative(root, file);
  return (
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/** Whether a path lies in the repository, outside every `node_modules` folder. */
export function sourceFile(root: string, file: string): boolean {
  return (
    inside(root, file) &&
    !logical(root, file).split("/").includes("node_modules")
  );
}

export function repositoryOwned(
  sourceRoot: string,
  dependencyRoots: readonly string[],
  file: string,
): boolean {
  return (
    sourceFile(sourceRoot, file) &&
    !dependencyRoots.some((root) => inside(root, file))
  );
}

function normalized(file: string): boolean {
  return (
    file.startsWith("/") &&
    (file === "/" ||
      (!file.endsWith("/") && !/\/(?:\/|\.\.?(?:\/|$))/.test(file)))
  );
}
