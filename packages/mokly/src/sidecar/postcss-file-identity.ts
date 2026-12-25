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
      const selected = named(canonical);
      if (selected.dev === opened.dev && selected.ino === opened.ino)
        identity.canonical = canonical;
    } catch {
      /* An unavailable name never replaces descriptor evidence. */
    }
    return identity;
  } catch {
    return;
  }
}

/** Node 22 on Windows gives volume 0 for a path, and the real volume for a descriptor. */
function named(file: string): fs.BigIntStats {
  const status = stat(file, { bigint: true });
  if (status.dev !== 0n) return status;
  const fd = open(file, "r");
  try {
    return fstat(fd, { bigint: true });
  } finally {
    close(fd);
  }
}
