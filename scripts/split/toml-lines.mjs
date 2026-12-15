/**
 * A line model of TOML text, for a filter that keeps each line that it does
 * not drop. The text becomes a list of items. Each item is a run of whole
 * lines: a blank line, a comment line, a table header, or an entry with every
 * line of its value. The reader throws on text that it cannot read safely.
 */

/** The scan state at the start of a value: no open bracket and no open string. */
const START = { depth: 0, string: "" };

/** Read TOML text into items. */
export function tomlItems(text) {
  if (text.includes("\r"))
    throw new Error("the text has CR line ends; the filter reads LF ends only");
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const items = [];
  let table = [];
  let open;
  lines.forEach((line, index) => {
    const where = `line ${index + 1}`;
    if (open) {
      const scan = scanValue(line, 0, open.state, where);
      open.item.lines.push(line);
      open.item.value += `\n${line.slice(0, scan.end)}`;
      open.state = scan.state;
      if (isClosed(scan.state, where)) {
        finishValue(open.item);
        open = undefined;
      }
      return;
    }
    const start = line.search(/\S/);
    if (start === -1) return items.push({ kind: "blank", lines: [line] });
    if (line[start] === "#")
      return items.push({ kind: "comment", lines: [line] });
    if (line[start] === "[") {
      const header = readHeader(line, start, where);
      table = header.table;
      return items.push({ kind: "header", lines: [line], where, ...header });
    }
    const item = readEntry(line, start, where, table);
    items.push(item);
    if (isClosed(item.state, where)) finishValue(item);
    else open = { item, state: item.state };
  });
  if (open) throw new Error(`${open.item.where}: the value does not end`);
  return items;
}

/** Read the first line of an entry: its key, and its value up to a comment. */
function readEntry(line, start, where, table) {
  const key = readKey(line, start, where);
  if (line[key.end] !== "=")
    throw new Error(`${where}: expected = after the key`);
  const valueStart = skipSpaces(line, key.end + 1);
  const scan = scanValue(line, valueStart, START, where);
  const value = line.slice(valueStart, scan.end);
  return {
    kind: "entry",
    lines: [line],
    where,
    table,
    key: key.segments,
    value,
    valueStart,
    valueEnd: valueStart + value.trimEnd().length,
    state: scan.state,
  };
}

function finishValue(item) {
  item.value = item.value.trim();
  if (item.value === "")
    throw new Error(`${item.where}: the entry has no value`);
}

function isClosed(state, where) {
  if (state.depth < 0) throw new Error(`${where}: a bracket closes twice`);
  return state.depth === 0 && state.string === "";
}

/**
 * Scan a value from a column to the end of the line or the start of a
 * comment. The state carries an open bracket or an open multi-line string to
 * the next line.
 */
function scanValue(text, from, state, where) {
  let { depth, string } = state;
  let index = from;
  while (index < text.length) {
    if (string) {
      const end = multilineStringEnd(text, index, string);
      if (end === -1) return { state: { depth, string }, end: text.length };
      string = "";
      index = end;
      continue;
    }
    const character = text[index];
    if (character === "#") break;
    const delimiter = text.slice(index, index + 3);
    if (delimiter === '"""' || delimiter === "'''") {
      string = delimiter;
      index += 3;
    } else if (character === '"' || character === "'") {
      index = stringEnd(text, index, where);
    } else {
      if (character === "[" || character === "{") depth += 1;
      if (character === "]" || character === "}") depth -= 1;
      index += 1;
    }
  }
  return { state: { depth, string }, end: index };
}

/** The column after a multi-line string that ends on this line, or -1. */
function multilineStringEnd(text, from, delimiter) {
  for (let index = from; index < text.length; index += 1) {
    if (delimiter === '"""' && text[index] === "\\") index += 1;
    else if (text.startsWith(delimiter, index)) {
      // Up to two quotes directly before the delimiter belong to the string.
      let end = index + 3;
      while (text[end] === delimiter[0] && end < index + 5) end += 1;
      return end;
    }
  }
  return -1;
}

/** The column after a one-line string that starts at a quote. */
function stringEnd(text, from, where) {
  const quote = text[from];
  for (let index = from + 1; index < text.length; index += 1) {
    if (quote === '"' && text[index] === "\\") index += 1;
    else if (text[index] === quote) return index + 1;
  }
  throw new Error(`${where}: a string does not end on its line`);
}

function skipSpaces(text, from) {
  let index = from;
  while (text[index] === " " || text[index] === "\t") index += 1;
  return index;
}

/** Read a dotted key, such as `a."b c".d`, from a column. */
function readKey(text, from, where) {
  const segments = [];
  let index = from;
  for (;;) {
    index = skipSpaces(text, index);
    const quote = text[index];
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, index + 1);
      const segment = text.slice(index + 1, end);
      if (end === -1 || (quote === '"' && segment.includes("\\")))
        throw new Error(`${where}: cannot read the quoted key`);
      segments.push(segment);
      index = end + 1;
    } else {
      const bare = /^[A-Za-z0-9_-]+/.exec(text.slice(index));
      if (!bare) throw new Error(`${where}: cannot read the key`);
      segments.push(bare[0]);
      index += bare[0].length;
    }
    index = skipSpaces(text, index);
    if (text[index] !== ".") return { segments, end: index };
    index += 1;
  }
}

function readHeader(line, start, where) {
  const array = line.startsWith("[[", start);
  const key = readKey(line, start + (array ? 2 : 1), where);
  const close = array ? "]]" : "]";
  const rest = line.slice(key.end + close.length).trim();
  if (!line.startsWith(close, key.end) || (rest && !rest.startsWith("#")))
    throw new Error(`${where}: cannot read the table header`);
  return { table: key.segments, array };
}

/** The parts of a value list split at its top-level commas, each trimmed. */
function splitTopLevel(text, where) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    const delimiter = text.slice(index, index + 3);
    if (delimiter === '"""' || delimiter === "'''") {
      index = multilineStringEnd(text, index + 3, delimiter);
      if (index === -1) throw new Error(`${where}: a string does not end`);
      continue;
    }
    if (character === '"' || character === "'") {
      index = stringEnd(text, index, where);
      continue;
    }
    if (character === "[" || character === "{") depth += 1;
    if (character === "]" || character === "}") depth -= 1;
    if (character === "," && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
    index += 1;
  }
  const last = text.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}

/** The keys and the values of an inline table, or undefined for another value. */
export function inlineTable(value, where) {
  if (!value.startsWith("{") || !value.endsWith("}")) return undefined;
  const entries = new Map();
  for (const part of splitTopLevel(value.slice(1, -1), where)) {
    const key = readKey(part, 0, where);
    if (part[key.end] !== "=")
      throw new Error(`${where}: expected = after the key`);
    entries.set(key.segments.join("."), part.slice(key.end + 1).trim());
  }
  return entries;
}

/** The elements of an array value, or undefined for another value. */
export function arrayElements(value, where) {
  if (!value.startsWith("[") || !value.endsWith("]")) return undefined;
  return splitTopLevel(value.slice(1, -1), where);
}

/** The text of a string value without escapes, or undefined for another value. */
export function stringValue(value) {
  const match = /^"([^"\\\n]*)"$/.exec(value) ?? /^'([^'\n]*)'$/.exec(value);
  return match?.[1];
}
