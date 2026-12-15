import { normalizePath } from "./copy-paths.mjs";
import { wordSpans } from "./shell-words.mjs";

/** The npm options that take the next word as their value. */
const NPM_VALUES = new Set([
  "--prefix",
  "-C",
  "--workspace",
  "-w",
  "--userconfig",
  "--globalconfig",
  "--cache",
  "--registry",
  "--loglevel",
  "--script-shell",
  "--tag",
  "--otp",
  "--node-options",
  "--package",
  "--call",
]);

/** The npm options that take no value. */
const NPM_FLAGS = new Set([
  "-s",
  "--silent",
  "-q",
  "--quiet",
  "-d",
  "--verbose",
  "--if-present",
  "--ignore-scripts",
  "--foreground-scripts",
  "--workspaces",
  "-ws",
  "--include-workspace-root",
  "--yes",
  "-y",
  "--no",
  "--json",
  "--parseable",
  "--offline",
  "--prefer-offline",
  "--prefer-online",
  "--dry-run",
  "--force",
]);

/** The options of npx that take the next word as their value. */
const NPX_VALUES = new Set(["-p", "-c", ...NPM_VALUES]);

/** The npm commands that run a script by name, and the aliases of `test`. */
const RUN = new Set(["run", "run-script", "rum", "urn"]);
const TEST = new Set(["test", "t", "tst"]);
const EXEC = new Set(["exec", "x"]);

/**
 * Read one command of a script as an npm or an npx call, or resolve undefined
 * for another command. The result holds the npm options, with the column
 * where each one starts and where its value ends, the npm command, the script
 * name, and the tool that `npm exec` or npx runs. `readEnd` is the column
 * where the text that the copy reads ends: at `&`, at a subshell, and at the
 * tool when its arguments call npm again. The arguments after `--` are read
 * and never run a root script. `unsure` gives the reason when the copy cannot
 * read the command: an npm option that it does not know before the script
 * name, or a shell variable in a word that npm reads.
 */
export function parseNpmCommand(command) {
  const spans = wordSpans(command);
  let index = 0;
  while (/^[A-Za-z_]\w*=/.test(spans[index]?.word ?? "")) index += 1;
  const tool = spans[index]?.word;
  if (tool !== "npm" && tool !== "npx") return undefined;
  const parsed = { tool, options: [], readEnd: command.length };
  const values = tool === "npx" ? NPX_VALUES : NPM_VALUES;
  for (index += 1; index < spans.length; index += 1) {
    const { word, start, end } = spans[index];
    if (unread(command, spans[index])) return { ...parsed, readEnd: start };
    const runsTool = tool === "npx" || EXEC.has(parsed.command ?? "");
    if (word === "--" && runsTool && index + 1 < spans.length) {
      parsed.runs = spans[index + 1].word;
      return { ...parsed, readEnd: toolEnd(command, spans, index + 1) };
    }
    if (word === "--") break;
    if (word.includes("$"))
      return unsure(
        parsed,
        `the npm word ${command.slice(start, end)} holds a shell variable`,
      );
    if (word.startsWith("-") && word !== "-") {
      const equals = word.indexOf("=");
      if (equals !== -1)
        parsed.options.push({
          name: word.slice(0, equals),
          value: word.slice(equals + 1),
          start,
          end,
        });
      else if (values.has(word)) {
        const value = spans[index + 1];
        if (value === undefined)
          return unsure(parsed, `the npm option ${word} has no value`);
        parsed.options.push({
          name: word,
          value: value.word,
          start,
          end: value.end,
        });
        index += 1;
      } else if (NPM_FLAGS.has(word) || word.startsWith("--no-"))
        parsed.options.push({ name: word, start, end });
      else if (pending(parsed))
        return unsure(parsed, `it does not know the npm option ${word}`);
      continue;
    }
    if (runsTool) {
      parsed.runs = word;
      return { ...parsed, readEnd: toolEnd(command, spans, index) };
    }
    if (parsed.command === undefined) parsed.command = word;
    else if (RUN.has(parsed.command) && parsed.script === undefined)
      parsed.script = word;
  }
  const rest = spans.slice(index).find((span) => unread(command, span));
  return rest === undefined ? parsed : { ...parsed, readEnd: rest.start };
}

/** Whether the parser still needs a word to know the npm command or script. */
function pending(parsed) {
  if (parsed.tool === "npx" || parsed.command === undefined) return true;
  if (RUN.has(parsed.command)) return parsed.script === undefined;
  return EXEC.has(parsed.command);
}

function unsure(parsed, reason) {
  return { ...parsed, unsure: reason, readEnd: 0 };
}

/** Whether a word ends the text that the copy reads: `&` or a subshell. */
function unread(command, { start, end }) {
  const raw = command.slice(start, end);
  return raw === "&" || raw.startsWith("(") || raw.endsWith(")");
}

/** The end of the read text of a tool command: its arguments must not call npm. */
function toolEnd(command, spans, toolIndex) {
  for (const span of spans.slice(toolIndex + 1)) {
    if (unread(command, span)) return span.start;
    if (span.word === "npm" || span.word === "npx")
      return spans[toolIndex].start;
  }
  return command.length;
}

/**
 * Whether the command runs the scripts of a package other than the root: a
 * workspace option, or a prefix other than the root folder.
 */
function selectsPackage(parsed) {
  return parsed.options.some(
    ({ name, value }) =>
      name === "--workspace" ||
      name === "-w" ||
      ((name === "--workspaces" || name === "-ws") && value !== "false") ||
      ((name === "--prefix" || name === "-C") &&
        normalizePath(value ?? "") !== "."),
  );
}

/**
 * The root script that an npm command runs: the script name of `run` or
 * `run-script`, or `test` or `start`, when the command selects no other
 * package. `npm exec`, npx, and an unsure command run no root script.
 */
export function rootScript(parsed) {
  if (parsed.tool !== "npm" || parsed.unsure !== undefined) return undefined;
  if (selectsPackage(parsed)) return undefined;
  if (RUN.has(parsed.command ?? "")) return parsed.script;
  if (TEST.has(parsed.command ?? "")) return "test";
  return parsed.command === "start" ? "start" : undefined;
}

/** The options that select one workspace: `--workspace X` and `-w X`. */
export function workspaceOptions(parsed) {
  return parsed.options.filter(
    ({ name, value }) =>
      (name === "--workspace" || name === "-w") && value !== undefined,
  );
}
