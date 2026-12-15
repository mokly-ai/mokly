/** The fields of a lock entry that the public lock keeps as the source lock has them. */
const PINNED = ["version", "resolved", "integrity"];

/**
 * The problems of the public package-lock.json against the source lock. Each
 * entry of the public lock is in the source lock: a link with the same
 * `resolved`, any other entry with the same `version`, `resolved`, and
 * `integrity`. The flags that npm derives from the graph, such as `dev`, can
 * change. No entry and no link target is at or under a private path.
 */
export function packageLockProblems(sourceLock, targetLock, paths) {
  const source = lockEntries(sourceLock, "the source package-lock.json");
  const target = lockEntries(targetLock, "package-lock.json");
  const problems = [];
  for (const [key, entry] of target) {
    if (key === "") continue;
    const before = source.get(key);
    const link = entry.link === true;
    if (before === undefined)
      problems.push(
        `package-lock.json adds ${key}, which the source lock does not hold`,
      );
    else {
      const fields = link ? ["resolved"] : PINNED;
      const changed = fields.filter((field) => before[field] !== entry[field]);
      if (changed.length > 0)
        problems.push(
          `package-lock.json changes the ${wordList(changed)} of ${key}`,
        );
    }
    const hidden = paths.privateAncestor(key);
    if (hidden !== undefined)
      problems.push(
        `package-lock.json holds ${key}, which is at or under the private path ${hidden}`,
      );
    const resolved = typeof entry.resolved === "string" ? entry.resolved : "";
    const linked = link ? paths.privateAncestor(resolved) : undefined;
    if (linked !== undefined)
      problems.push(
        `package-lock.json links ${key} to ${resolved}, which is at or under the private path ${linked}`,
      );
  }
  return problems;
}

/** The entries of the `packages` object of a lock, by key. */
export function lockEntries(lock, label) {
  const packages =
    lock !== null && typeof lock === "object" ? lock.packages : undefined;
  if (packages === null || typeof packages !== "object")
    throw new Error(`${label} has no packages object`);
  const entries = new Map();
  for (const [key, entry] of Object.entries(packages)) {
    if (entry === null || typeof entry !== "object")
      throw new Error(`${label} has an entry ${key} that is not an object`);
    entries.set(key, entry);
  }
  return entries;
}

function wordList(words) {
  if (words.length < 3) return words.join(" and ");
  return `${words.slice(0, -1).join(", ")}, and ${words.at(-1)}`;
}
