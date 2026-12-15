import { normalizePath } from "./copy-paths.mjs";
import {
  parseNpmCommand,
  rootScript,
  workspaceOptions,
} from "./npm-command.mjs";
import { commandParts } from "./shell-words.mjs";

/** The characters that end a path in the text of a script. */
const NOT_PATH = /[\s"'`=;&|<>()$,\\]+/;

/** The first character of a glob pattern in a path. */
const GLOB_START = /[*?[{]/;

/** A character that continues a word: not white space, a quote, or a shell operator. */
const WORD_CHARACTER = "[^\\s\"'`;&|()<>]";

/**
 * Filter the scripts of the root package.json. Each npm command is parsed
 * once, and the result serves the workspace edit and the dropped-script rule:
 *
 * - Each workspace option that names no public workspace goes, and the rest of
 *   the text stays exactly. A script whose command loses every workspace
 *   option goes.
 * - A script goes when its text names a path at or under a private path, or
 *   when one of its npm commands runs a dropped root script.
 * - A command that the parser cannot read keeps its text with a warning. So
 *   does a script that names a dropped script outside the commands that the
 *   parser reads.
 *
 * Each removed option, dropped script, and kept unsure script gives a warning.
 */
export function filterScripts(scripts, workspaces, paths, warnings) {
  const analyses = new Map();
  const kept = new Map();
  const dropped = new Map();
  for (const [name, script] of Object.entries(scripts)) {
    const analysis = analyzeScript(script, workspaces);
    analyses.set(name, analysis);
    const reason = analysis.emptied
      ? "it loses every workspace argument"
      : privatePathReason(analysis.text, paths);
    if (reason === undefined) kept.set(name, analysis.text);
    else dropped.set(name, reason);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of kept.keys()) {
      const runs = analyses.get(name).runs.find((run) => dropped.has(run));
      if (runs === undefined) continue;
      kept.delete(name);
      dropped.set(name, `it runs the dropped script ${runs}`);
      changed = true;
    }
  }
  for (const name of kept.keys()) {
    const { removed, unsure } = analyses.get(name);
    for (const option of removed)
      warnings.push(`package.json: removed ${option} from the script ${name}`);
    for (const reason of unsure)
      warnings.push(
        `package.json: the script ${name} keeps its text, because the copy cannot read one of its npm commands: ${reason}`,
      );
  }
  for (const [name, reason] of dropped)
    warnings.push(
      `package.json: dropped the script ${name}, because ${reason}`,
    );
  for (const name of kept.keys())
    for (const other of unreadNames(analyses.get(name), dropped))
      warnings.push(
        `package.json: the script ${name} keeps its text, but it names the dropped script ${other} outside the npm commands that the copy reads; check it`,
      );
  return Object.fromEntries(kept);
}

/**
 * Parse each command of a script once: edit its workspace options, and find
 * the root scripts that it runs and the text that the parser reads.
 */
function analyzeScript(script, workspaces) {
  const { parts, operators } = commandParts(script);
  const analysis = { script, removed: [], unsure: [], runs: [], read: [] };
  let offset = 0;
  const edited = parts.map((part, index) => {
    const start = offset;
    offset += part.length + (operators[index]?.length ?? 0);
    const parsed = parseNpmCommand(part);
    if (parsed === undefined) return part;
    if (parsed.unsure !== undefined) {
      analysis.unsure.push(parsed.unsure);
      return part;
    }
    analysis.read.push([start, start + parsed.readEnd]);
    const run = rootScript(parsed);
    if (run !== undefined) analysis.runs.push(run);
    const options = workspaceOptions(parsed);
    const gone = options.filter(
      ({ value }) => !workspaces.has(normalizePath(value)),
    );
    if (options.length > 0 && gone.length === options.length)
      analysis.emptied = true;
    analysis.removed.push(
      ...gone.map(({ start, end }) => part.slice(start, end)),
    );
    return removeRanges(part, gone);
  });
  analysis.text = edited
    .map((part, index) => part + (operators[index] ?? ""))
    .join("");
  return analysis;
}

/** Remove each option, with the white space before it, from a command. */
function removeRanges(command, options) {
  let text = command;
  for (const { start, end } of [...options].reverse()) {
    let from = start;
    while (from > 0 && /\s/.test(command[from - 1])) from -= 1;
    text = text.slice(0, from) + text.slice(end);
  }
  return text;
}

/** The dropped scripts that a script names outside the text that the parser reads. */
function unreadNames({ script, read }, dropped) {
  const names = [];
  for (const name of dropped.keys()) {
    const quoted = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const word = new RegExp(
      `(?<!${WORD_CHARACTER})${quoted}(?!${WORD_CHARACTER})`,
      "g",
    );
    for (const match of script.matchAll(word))
      if (!read.some(([from, to]) => match.index >= from && match.index < to)) {
        names.push(name);
        break;
      }
  }
  return names;
}

/**
 * Why a script names a private path, or undefined when it names none. The
 * script is read as text: each run of characters that can be in a path is a
 * candidate, also inside an option value, an assignment, or inline code. A
 * glob counts from its last literal folder.
 */
function privatePathReason(script, paths) {
  for (const part of script.split(NOT_PATH)) {
    const glob = part.search(GLOB_START);
    const slash = glob === -1 ? part.length : part.lastIndexOf("/", glob);
    const literal = part.slice(0, Math.max(slash, 0));
    if (literal === "" || literal === "." || literal === "..") continue;
    const hidden = paths.privateAncestor(literal);
    if (hidden !== undefined)
      return `it names ${normalizePath(literal)}, which is at or under the private path ${hidden}`;
  }
  return undefined;
}
