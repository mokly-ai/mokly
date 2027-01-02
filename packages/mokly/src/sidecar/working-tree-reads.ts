import { createHash } from "node:crypto";
import fs from "node:fs";

interface WorkingRead {
  /** SHA-256 of the bytes, or `null` for no file. */
  digest: string | null;
  state: string | undefined;
}

/**
 * The files of the working tree that decide what this process loads for a base, by their path: the
 * loaded files, the compared files, and the ignore files, each with its first bytes.
 */
const reads = new Map<string, WorkingRead>();

/** Read a file of the working tree that decides a load, once in this process. */
export function readWorkingFile(file: string): string | null {
  const known = reads.get(file);
  if (known) return known.digest;
  const state = fileState(file);
  const digest = state === undefined ? null : digestOf(fs.readFileSync(file));
  reads.set(file, { digest, state });
  return digest;
}

/** The digest of each such file, or `null` for an absent one. */
export function workingReads(): [string, string | null][] {
  return [...reads].map(([file, { digest }]) => [file, digest]);
}

/** Whether each such file still has its first bytes. Node keeps what it loaded before. */
export function workingReadsCurrent(): boolean {
  for (const [file, read] of reads) {
    const state = fileState(file);
    if (state === read.state) continue;
    const digest = state === undefined ? null : digestOf(fs.readFileSync(file));
    if (digest !== read.digest) return false;
    read.state = state;
  }
  return true;
}

export function digestOf(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The change time also covers a file whose modification time a program set. */
function fileState(file: string): string | undefined {
  const stat = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
  return stat?.isFile()
    ? [stat.ino, stat.size, stat.ctimeNs].join(" ")
    : undefined;
}
