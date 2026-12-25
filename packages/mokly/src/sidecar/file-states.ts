import fs from "node:fs";

/**
 * The state of a regular file as `device:file:length:modified`, with the modification time in
 * nanoseconds since 1970. The core writes the same text, so the two can be compared. Take it
 * before the read, so that a later change of the file always gives another state. A file that
 * cannot be opened has none.
 */
export function fileState(file: string): string | undefined {
  let handle: number | undefined;
  try {
    handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    const stat = fs.fstatSync(handle, { bigint: true });
    if (!stat.isFile()) return undefined;
    const device = BigInt.asUintN(64, stat.dev);
    const index = BigInt.asUintN(64, stat.ino);
    return `${device}:${index}:${stat.size}:${stat.mtimeNs}`;
  } catch {
    return undefined;
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
}
