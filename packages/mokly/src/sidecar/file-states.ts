import fs from "node:fs";

export interface FileVersion {
  state: string;
  changed: bigint;
}

/**
 * The state of an opened file as `device:file:length:modified`, with the modification time in
 * nanoseconds since 1970. The core writes the same text, so the two can be compared. Take it
 * before the read, so that a later change of the file always gives another state.
 */
export function openedState(handle: number): string | undefined {
  return openedVersion(handle)?.state;
}

export function openedVersion(handle: number): FileVersion | undefined {
  const stat = fs.fstatSync(handle, { bigint: true });
  const state = statState(stat);
  return state === undefined ? undefined : { state, changed: stat.ctimeNs };
}

export function statState(stat: fs.BigIntStats): string | undefined {
  if (!stat.isFile()) return undefined;
  const device = BigInt.asUintN(64, stat.dev);
  const index = BigInt.asUintN(64, stat.ino);
  return `${device}:${index}:${stat.size}:${stat.mtimeNs}`;
}

/** The state of the regular file at a path. A file that cannot be opened has none. */
export function fileState(file: string): string | undefined {
  let handle: number | undefined;
  try {
    handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    return openedState(handle);
  } catch {
    return undefined;
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
}

/**
 * The state of a path as the core sees it, or `null` for no file. The core does not open a file
 * for its state, so a file that Mokly cannot open is present. Most paths of a lookup are absent,
 * and `existsSync` finds that without the cost of an error.
 */
export function pathState(file: string): string | null {
  if (!fs.existsSync(file)) return null;
  const opened = fileState(file);
  if (opened !== undefined) return opened;
  try {
    return statState(fs.statSync(file, { bigint: true })) ?? null;
  } catch {
    return null;
  }
}
