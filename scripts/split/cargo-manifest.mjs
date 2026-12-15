import { foldersHolding, matchFolders, normalizePath } from "./copy-paths.mjs";
import {
  arrayElements,
  inlineTable,
  stringValue,
  tomlItems,
} from "./toml-lines.mjs";

/**
 * Filter the root Cargo.toml for the public copy. The filter keeps each line
 * that it does not drop:
 *
 * - `[workspace] members` keeps each folder with a public `Cargo.toml`, and
 *   each glob that matches one.
 * - `[workspace.dependencies]` keeps each `path` entry of a public crate
 *   folder, and each other entry that a public member uses. Without
 *   `usedKeys`, every other entry stays.
 * - Each `[profile.*.package.NAME]` section stays when the public lock holds
 *   NAME. Without `lockedPackages`, every section stays.
 * - A comment block goes when any entry or section that it covers goes, so
 *   that no text about a dropped part stays. A block above a table header
 *   covers every section below it, with their entries, up to the next comment
 *   block. A block above entries covers them up to the next blank line,
 *   comment, or table header. Each dropped block gives a warning.
 */
export function filterCargoManifest(
  text,
  { publicFiles, usedKeys, lockedPackages },
) {
  const items = readManifest(text);
  const crates = foldersHolding(publicFiles, "Cargo.toml");
  const dropped = new Set();
  const replaced = new Map();
  items.forEach((item, index) => {
    if (item.kind === "header" && dropsSection(item, lockedPackages))
      for (const member of sectionItems(items, index)) dropped.add(member);
    if (item.kind !== "entry") return;
    const table = item.table.join(".");
    if (table === "workspace" && item.key.join(".") === "members") {
      const line = filterMembers(item, crates);
      if (line !== undefined) replaced.set(index, line);
    }
    if (
      table === "workspace.dependencies" &&
      !keepsDependency(item, crates, usedKeys)
    )
      dropped.add(index);
  });
  const warnings = dropCommentsOfDroppedItems(items, dropped);
  return { text: render(items, dropped, replaced), warnings };
}

/** Each `path` value of the manifest: a `path` key, or the `path` of an inline table. */
export function manifestPaths(text) {
  const paths = [];
  for (const item of readManifest(text)) {
    if (item.kind !== "entry") continue;
    const value =
      item.key.at(-1) === "path"
        ? item.value
        : inlineTable(item.value, item.where)?.get("path");
    const folder = value === undefined ? undefined : stringValue(value);
    if (folder !== undefined) paths.push(folder);
  }
  return paths;
}

function readManifest(text) {
  try {
    return tomlItems(text);
  } catch (error) {
    throw new Error(`Cargo.toml ${error.message}`, { cause: error });
  }
}

function refuse(item, reason) {
  return new Error(`Cargo.toml ${item.where}: ${reason}`);
}

function filterMembers(item, crates) {
  const elements =
    item.lines.length === 1 ? arrayElements(item.value, item.where) : undefined;
  if (elements === undefined)
    throw refuse(item, "the filter reads members as a list on one line");
  const kept = elements.filter((element) => {
    const member = stringValue(element);
    if (member === undefined)
      throw refuse(item, `cannot read the member ${element}`);
    return matchFolders(member, crates).length > 0;
  });
  if (kept.length === elements.length) return undefined;
  const line = item.lines[0];
  return `${line.slice(0, item.valueStart)}[${kept.join(", ")}]${line.slice(item.valueEnd)}`;
}

function keepsDependency(item, crates, usedKeys) {
  const key = item.key.join(".");
  if (item.key.length !== 1)
    throw refuse(
      item,
      `the filter reads one key for each dependency, not ${key}`,
    );
  if (item.lines.length > 1)
    throw refuse(item, `the entry ${key} spans lines; write it on one line`);
  const table = inlineTable(item.value, item.where);
  if (table === undefined && stringValue(item.value) === undefined)
    throw refuse(item, `cannot read the entry ${key}`);
  const pathValue = table?.get("path");
  if (pathValue === undefined)
    return usedKeys === undefined || usedKeys.has(key);
  const folder = stringValue(pathValue);
  if (folder === undefined)
    throw refuse(item, `cannot read the path of ${key}`);
  return crates.has(normalizePath(folder));
}

function dropsSection(header, lockedPackages) {
  const table = header.table.join(".");
  if (table.startsWith("workspace.dependencies."))
    throw refuse(
      header,
      `the filter reads [workspace.dependencies] entries on one line, not [${table}]`,
    );
  const [profile, , packageKey, name, ...rest] = header.table;
  if (profile !== "profile" || packageKey !== "package" || name === undefined)
    return false;
  if (rest.length > 0 || header.array || !/^(?:\*|[A-Za-z0-9_-]+)$/.test(name))
    throw refuse(header, `cannot read the profile section [${table}]`);
  return (
    lockedPackages !== undefined && name !== "*" && !lockedPackages.has(name)
  );
}

/** The header and the items of its section, up to the last entry of the section. */
function sectionItems(items, start) {
  let end = start;
  for (let index = start + 1; index < items.length; index += 1) {
    if (items[index].kind === "header") break;
    if (items[index].kind === "entry") end = index;
  }
  return Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
}

/**
 * The headers and the entries that a comment block directly above them
 * covers: up to the next comment block below a header, else up to the next
 * item that is not an entry.
 */
function coveredItems(items, start) {
  const covered = [];
  const sections = items[start]?.kind === "header";
  for (let index = start; index < items.length; index += 1) {
    const { kind } = items[index];
    if (kind === "comment" || (!sections && kind !== "entry")) break;
    if (kind !== "blank") covered.push(index);
  }
  return covered;
}

/** Drop each comment block that covers a dropped item, and warn about it. */
function dropCommentsOfDroppedItems(items, dropped) {
  const warnings = [];
  let index = 0;
  while (index < items.length) {
    if (items[index].kind !== "comment" || dropped.has(index)) {
      index += 1;
      continue;
    }
    let end = index;
    while (items[end + 1]?.kind === "comment") end += 1;
    const covered = coveredItems(items, end + 1);
    if (covered.some((member) => dropped.has(member))) {
      for (let comment = index; comment <= end; comment += 1)
        dropped.add(comment);
      warnings.push(
        `Cargo.toml: dropped the comment "${items[index].lines[0].trim()}", because an entry or a section below it goes`,
      );
    }
    index = end + 1;
  }
  return warnings;
}

/** Join the kept lines, with no blank line at either end and no two in a row. */
function render(items, dropped, replaced) {
  const lines = [];
  let blank = true;
  items.forEach((item, index) => {
    if (dropped.has(index) || (item.kind === "blank" && blank)) return;
    blank = item.kind === "blank";
    lines.push(...(replaced.has(index) ? [replaced.get(index)] : item.lines));
  });
  if (blank && lines.length > 0) lines.pop();
  return `${lines.join("\n")}\n`;
}
