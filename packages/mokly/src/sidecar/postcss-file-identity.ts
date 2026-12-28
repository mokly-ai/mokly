import fs from "node:fs";

import type { PostcssFileIdentity } from "../generated/sidecar/PostcssFileIdentity.js";

const fstat = fs.fstatSync;
const stat = fs.statSync;
const open = fs.openSync;
const close = fs.closeSync;
const realpath = fs.realpathSync.native;

/** Object identity comes from the open descriptor, not a second content read. */
export function fileIdentity(
  fd: number,
  file: string,
): PostcssFileIdentity | undefined {
  try {
    const opened = fstat(fd, { bigint: true });
    if (!opened.isFile() || opened.ino === 0n) return;
    const identity: PostcssFileIdentity = {
      object: `${opened.dev}:${opened.ino}`,
    };
    try {
      const canonical = realpath(file);
      if (names(canonical, opened)) identity.canonical = canonical;
    } catch {
      /* An unavailable name never replaces descriptor evidence. */
    }
    return identity;
  } catch {
    return;
  }
}

/**
 * Some Node versions give a wrong volume for a path on Windows, so a descriptor
 * decides when only the volume differs.
 */
function names(file: string, { dev, ino }: fs.BigIntStats): boolean {
  const status = stat(file, { bigint: true });
  if (status.ino !== ino || status.dev === dev) return status.ino === ino;
  const fd = open(file, "r");
  try {
    const selected = fstat(fd, { bigint: true });
    return selected.dev === dev && selected.ino === ino;
  } finally {
    close(fd);
  }
}
