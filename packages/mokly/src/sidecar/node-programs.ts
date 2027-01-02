/** Which commands of a module start another Node process. */
import fs from "node:fs";
import path from "node:path";

const { closeSync, openSync, readSync, realpathSync, statSync } = fs;

/** The command of a child process, in the parts that the caller gives. */
export interface Command {
  parts: readonly unknown[];
  folder?: unknown;
}

/**
 * Whether a command can start Node. A word of it can be Node under any name, or a script, such as the
 * one of a package manager. Each word counts, because a shell or another program can start it.
 */
export function startsNode({ parts, folder }: Command): boolean {
  const text = parts.flat().filter((part) => typeof part === "string");
  const words = text.flatMap((part) => [
    part,
    ...part.split(/[\s;&|()<>"'`=]+/),
  ]);
  const cwd = folder instanceof URL || !folder ? "" : String(folder);
  return [...new Set(words)].some(
    (word) => word !== "" && places(word, cwd).some(nodeProgram),
  );
}

/** Where a word can name a program: below the folder of the command, or on the search path. */
function places(word: string, folder: string): string[] {
  const own = path.resolve(folder, word);
  if (/[\\/]/.test(word)) return [own];
  const search = (process.env["PATH"] ?? "").split(path.delimiter);
  const names =
    process.platform === "win32"
      ? ["", ".exe", ".cmd", ".bat"].map((end) => word + end)
      : [word];
  return [
    own,
    ...search.flatMap((folder) => names.map((name) => path.join(folder, name))),
  ];
}

function nodeProgram(file: string): boolean {
  try {
    if (!statSync(file).isFile()) return false;
    const real = realpathSync(file);
    // A version manager names a link `node` that leads to a program of its own.
    return (
      real === realpathSync(process.execPath) ||
      [file, real].some((name) =>
        /^node(?:\.exe)?$|\.(?:cmd|bat)$/i.test(path.basename(name)),
      ) ||
      firstBytes(real) === "#!"
    );
  } catch {
    return false;
  }
}

function firstBytes(file: string): string {
  const handle = openSync(file, "r");
  try {
    const bytes = Buffer.alloc(2);
    readSync(handle, bytes, 0, 2, 0);
    return bytes.toString("latin1");
  } finally {
    closeSync(handle);
  }
}
