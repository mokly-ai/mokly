import path from "node:path";

/**
 * A repository path in one form: no `./` start, no trailing `/`, and no empty
 * or `.` segment inside. The root is `.`.
 */
export function normalizePath(name) {
  const normal = path.posix.normalize(name);
  return normal.length > 1 && normal.endsWith("/")
    ? normal.slice(0, -1)
    : normal;
}

/** Each file, and each folder that holds one, as repository paths. */
function withFolders(files) {
  const paths = new Set();
  for (const file of files) {
    let current = file;
    while (current !== "." && !paths.has(current)) {
      paths.add(current);
      current = path.posix.dirname(current);
    }
  }
  return paths;
}

/**
 * The paths of the source and of its public copy. A private path is a path
 * that the source tracks, or a folder that holds tracked files, where the copy
 * holds no file at or under it.
 */
export function copyPaths(trackedFiles, publicFiles) {
  const tracked = withFolders(trackedFiles);
  const published = withFolders(publicFiles);
  const isPrivate = (name) => tracked.has(name) && !published.has(name);
  return {
    /** Whether the copy holds a file at the path or under it. */
    holds: (name) => published.has(normalizePath(name)),
    /** Whether the path is private. */
    isPrivate: (name) => isPrivate(normalizePath(name)),
    /** The highest private path at or above the path, if one exists. */
    privateAncestor(name) {
      const segments = normalizePath(name).split("/");
      for (let length = 1; length <= segments.length; length += 1) {
        const candidate = segments.slice(0, length).join("/");
        if (isPrivate(candidate)) return candidate;
      }
      return undefined;
    },
  };
}

/** The folders below the root that hold a file of this name. */
export function foldersHolding(files, fileName) {
  const folders = new Set();
  for (const file of files) {
    const folder = path.posix.dirname(file);
    if (folder !== "." && path.posix.basename(file) === fileName)
      folders.add(folder);
  }
  return folders;
}

/** Whether a workspace entry is a glob rather than one folder. */
export function isGlob(entry) {
  return /[*?[\]{}!]/.test(entry);
}

/**
 * The folders that a Cargo member or an npm workspace entry names: the folder
 * itself, or each folder that its glob matches. In a glob, `*` and `?` match
 * inside one segment, and a `**` segment matches any number of segments.
 */
export function matchFolders(entry, folders) {
  const normal = normalizePath(entry);
  if (!isGlob(normal)) return folders.has(normal) ? [normal] : [];
  const pattern = folderPattern(normal);
  return [...folders].filter((folder) => pattern.test(folder)).sort();
}

function folderPattern(glob) {
  if (/[[\]{}!]/.test(glob))
    throw new Error(
      `the glob ${glob} uses a form that the split does not read; use *, ?, and ** only`,
    );
  const segments = glob.split("/");
  const parts = segments.map((segment, index) => {
    if (segment !== "**")
      return [...segment]
        .map((character) =>
          character === "*"
            ? "[^/]*"
            : character === "?"
              ? "[^/]"
              : character.replace(/[.+^$()|\\]/, "\\$&"),
        )
        .join("");
    return index === segments.length - 1 ? ".*" : "(?:[^/]+/)*";
  });
  const source = parts
    .map((part, index) =>
      segments[index] === "**" || index === parts.length - 1
        ? part
        : `${part}/`,
    )
    .join("");
  return new RegExp(`^${source}$`);
}

/** At most the first twenty paths of a list, for a message. */
export function pathList(paths) {
  const shown = paths.slice(0, 20).join(", ");
  return paths.length > 20 ? `${shown}, and ${paths.length - 20} more` : shown;
}
