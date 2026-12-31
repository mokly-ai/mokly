import fs from "node:fs";
import path from "node:path";

/** Whether nothing is at `file` in the existing folder `folder`. */
export function goneFrom(folder: string, file: string): boolean {
  const entry = (name: string) => fs.lstatSync(name, { throwIfNoEntry: false });
  try {
    return entry(file) === undefined && entry(folder)?.isDirectory() === true;
  } catch {
    return false;
  }
}

export function linked(file: string): boolean {
  return (
    fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true
  );
}

/** Whether a file changed after `time`, or is gone although a read found it. */
export function changedSince(
  file: string,
  time: number,
  versions: ReadonlySet<string | null>,
): boolean {
  try {
    const { ctimeMs, mtimeMs } = fs.statSync(file);
    return Math.max(ctimeMs, mtimeMs) >= time;
  } catch {
    return [...versions].some((digest) => digest !== null);
  }
}

/** The path behind the links of `file`, or of the folder of a file that is gone. */
export function physical(file: string): string {
  try {
    return fs.realpathSync(file);
  } catch {
    const folder = path.dirname(file);
    return folder === file
      ? file
      : path.join(physical(folder), path.basename(file));
  }
}
