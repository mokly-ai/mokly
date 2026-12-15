/** The fields that identify a locked package. */
const FIELDS = ["name", "version", "source", "checksum"];

/** The packages of a Cargo.lock, each with its name, version, source, and checksum. */
export function lockedPackages(text) {
  const packages = [];
  let current;
  for (const line of text.split("\n")) {
    if (line.trim() === "[[package]]") {
      current = { name: "", version: "", source: "", checksum: "" };
      packages.push(current);
    } else if (line.startsWith("[")) {
      current = undefined;
    } else if (current) {
      const field = /^(\w+) = "([^"\\]*)"$/.exec(line);
      if (field && FIELDS.includes(field[1])) current[field[1]] = field[2];
    }
  }
  return packages;
}

/**
 * One problem for each package of the public lock that the source lock does
 * not hold with the same name, version, source, and checksum.
 */
export function cargoLockProblems(sourceText, targetText) {
  const sourcePackages = lockedPackages(sourceText);
  const known = new Set(sourcePackages.map(packageKey));
  return lockedPackages(targetText)
    .filter((locked) => !known.has(packageKey(locked)))
    .map((locked) => `Cargo.lock ${lockChange(locked, sourcePackages)}`);
}

function packageKey(locked) {
  return FIELDS.map((field) => locked[field]).join("\n");
}

function lockChange(locked, sourcePackages) {
  const label = `${locked.name} ${locked.version}`;
  const named = sourcePackages.filter(({ name }) => name === locked.name);
  if (named.length === 0)
    return `adds the package ${label}, which the source lock does not hold`;
  const same = named.find(({ version }) => version === locked.version);
  if (same === undefined) {
    const versions = named.map(({ version }) => version).join(", ");
    return `changes the version of ${locked.name} to ${locked.version}; the source lock holds ${versions}`;
  }
  const changed = ["source", "checksum"].filter(
    (field) => same[field] !== locked[field],
  );
  return `changes the ${changed.join(" and ")} of ${label}`;
}
