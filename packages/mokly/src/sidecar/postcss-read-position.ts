import fs from "node:fs";

import type { PostcssFileIdentity } from "../generated/sidecar/PostcssFileIdentity.js";

import { observeRange } from "./postcss-evidence.js";
import { fileIdentity } from "./postcss-file-identity.js";
import { nativeBytes } from "./postcss-read-arguments.js";

type Descriptor = {
  path: string;
  offset: number | undefined;
  pending: Set<Ticket>;
  inspect: () => PostcssFileIdentity | undefined;
};
type Ticket = {
  descriptor: Descriptor;
  offset: number | undefined;
  sequential: boolean;
  valid: boolean;
  suppressed: boolean;
  identity: PostcssFileIdentity | undefined;
};
const descriptors = new Map<number, Descriptor>();
const readersKey = Symbol.for("mokly.postcss.syncReaders");
/** The preload and the worker each have a copy of this module, and they share the readers. */
const syncReaders =
  (Reflect.get(globalThis, readersKey) as Set<unknown> | undefined) ??
  new Set<unknown>([fs.openSync, fs.readSync]);
Reflect.set(globalThis, readersKey, syncReaders);
let suppressed = 0;
let opaqueCursors = false;
const wholeIdentities: Array<(identity: PostcssFileIdentity) => void> = [];

export function markSyncReader(reader: unknown): void {
  syncReaders.add(reader);
}
export function nativeSyncReaders(): boolean {
  return syncReaders.has(fs.openSync) && syncReaders.has(fs.readSync);
}
export function wholeRead<T>(
  read: () => T,
  identity: (value: PostcssFileIdentity) => void,
): T {
  suppressed++;
  wholeIdentities.push(identity);
  try {
    return read();
  } finally {
    suppressed--;
    wholeIdentities.pop();
  }
}

export function opened(
  fd: number,
  file: string,
  inspect: () => PostcssFileIdentity | undefined = () => fileIdentity(fd, file),
): void {
  closed(fd);
  descriptors.set(fd, {
    path: file,
    offset: opaqueCursors ? undefined : 0,
    pending: new Set(),
    inspect,
  });
  const wholeIdentity = wholeIdentities.at(-1);
  if (wholeIdentity) {
    const identity = inspect();
    if (identity) wholeIdentity(identity);
  }
}

export function closed(fd: number): void {
  invalidate(fd);
  descriptors.delete(fd);
}

/**
 * A synchronous whole read asks its descriptor only for the size that the file
 * has. So the end gets an own record when observed reads delivered exactly the
 * returned bytes.
 */
export function readToEnd(fd: number, read: () => unknown): unknown {
  const state = descriptors.get(fd);
  const start = state?.offset;
  const result = read();
  if (
    start !== undefined &&
    descriptors.get(fd) === state &&
    ArrayBuffer.isView(result) &&
    state?.offset === start + nativeBytes(result).length
  )
    finish(begin(fd, null), new Uint8Array(), Infinity);
  return result;
}

/** Unobserved offset changes cannot supply a guessed sequential position. */
export function invalidate(fd: number): void {
  const state = descriptors.get(fd);
  if (!state) return;
  state.offset = undefined;
  for (const ticket of state.pending) ticket.valid = false;
}

/** Native descriptor access can move offsets without a JavaScript completion event. */
export function opaqueDescriptorAccess(): void {
  opaqueCursors = true;
  for (const fd of descriptors.keys()) invalidate(fd);
}

/**
 * Start one read. An untracked descriptor, such as one opened before the
 * preload, records nothing. A sequential read starts at the known cursor and
 * records nothing once that cursor is unknown; a read at an explicit position
 * records its range even then.
 */
export function begin(fd: number, position: unknown): Ticket | undefined {
  const descriptor = descriptors.get(fd);
  if (!descriptor) return;
  const sequential =
    position === undefined ||
    position === null ||
    position === -1 ||
    position === -1n;
  const explicit = typeof position === "bigint" ? Number(position) : position;
  if (
    !sequential &&
    (typeof explicit !== "number" ||
      !Number.isSafeInteger(explicit) ||
      explicit < 0)
  ) {
    invalidate(fd);
    return;
  }
  if (sequential && [...descriptor.pending].some((ticket) => ticket.sequential))
    invalidate(fd);
  const ticket: Ticket = {
    descriptor,
    offset: sequential ? descriptor.offset : Number(explicit),
    sequential,
    valid: true,
    suppressed: suppressed > 0,
    identity: suppressed > 0 ? undefined : descriptor.inspect(),
  };
  descriptor.pending.add(ticket);
  return ticket;
}

/**
 * Completion hashes delivered bytes before the callback or promise returns
 * them. `requested` is infinite for a read of the rest of the file. Without
 * it, the read counts as complete.
 */
export function finish(
  ticket: Ticket | undefined,
  bytes?: Uint8Array,
  requested?: number,
): void {
  if (!ticket) return;
  const state = ticket.descriptor;
  state.pending.delete(ticket);
  if (!bytes) {
    if (ticket.sequential) state.offset = undefined;
    return;
  }
  if (!ticket.valid || ticket.offset === undefined) return;
  if (!ticket.suppressed) {
    const asked = Math.max(requested ?? 0, bytes.length);
    observeRange(state.path, ticket.offset, bytes, asked, ticket.identity);
  }
  if (ticket.sequential) state.offset = ticket.offset + bytes.length;
}
