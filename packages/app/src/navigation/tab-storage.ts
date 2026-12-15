/**
 * What this browser tab keeps for itself, as JSON under one key per record.
 *
 * Each record has an owner: one account, by the signed-in user ID, or the
 * tab, which serves whoever reads it. Every read, write and removal names the
 * owner, and the owner is part of the key, so the records of two accounts
 * never replace each other, and a read answers only with the owner's own
 * record. A read also removes the record of the same name that any other
 * owner keeps, and the owner's own record once it lapsed: a record can carry
 * the time it lapses, in milliseconds since the epoch, as its `expiresAt`. So
 * no account reads what another account left in the tab, and a sign-out needs
 * to remove nothing.
 *
 * A page with no window, storage the browser refuses and a value that is not
 * JSON all keep nothing, and nothing throws: every record kept here is the
 * tab's convenience, never what a write depends on. Each owner of a record
 * parses what it reads, because the tab may hold a value of another shape.
 */

/** Whom one record serves: one account, by its user ID, or the tab. */
export type RecordOwner = { kind: "account"; userId: string } | { kind: "tab" };

/** The owner that is one signed-in account. */
export function accountOwner(userId: string): RecordOwner {
  return { kind: "account", userId };
}

/** The start of every key that this module keeps. */
const keyPrefix = "mkc:";

/**
 * The key of one owner's record: the record's name, then `@` and the owner.
 * The owner's part holds no `@`, so the part after a name's `@` names exactly
 * one owner.
 */
function recordKey(owner: RecordOwner, name: string): string {
  const whose = owner.kind === "tab" ? "tab" : `account:${owner.userId}`;
  return `${keyPrefix}${name}@${whose}`;
}

/** Whether a key holds a record of one name, whatever its owner. */
function holdsName(key: string, name: string): boolean {
  const start = `${keyPrefix}${name}@`;
  return key.startsWith(start) && !key.slice(start.length).includes("@");
}

function tabStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Every key the tab holds, read before any of them is removed. */
function keysOf(storage: Storage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== null) keys.push(key);
  }
  return keys;
}

/** Whether a value carries a lapse time that `now` has reached. */
function lapsed(value: unknown, now: number): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "expiresAt" in value &&
    typeof value.expiresAt === "number" &&
    value.expiresAt <= now
  );
}

/** Whether a stored text holds a record that carries a lapse time. */
function carriesLapse(raw: string | null): boolean {
  if (raw === null) return false;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && "expiresAt" in value;
  } catch {
    return false;
  }
}

/**
 * The value that the owner's record of `name` holds at `now`, in milliseconds
 * since the epoch, or nothing. The read removes the record of `name` that any
 * other owner keeps when that record carries a lapse time, such as a Billing
 * record, and the owner's own record once it lapsed. A record without a lapse
 * time, such as a setup draft, stays for its owner. Reading keeps a live
 * record.
 */
export function readTabRecord(
  owner: RecordOwner,
  name: string,
  now: number,
): unknown {
  const storage = tabStorage();
  if (storage === undefined) return undefined;
  const key = recordKey(owner, name);
  try {
    for (const other of keysOf(storage)) {
      if (
        other !== key &&
        holdsName(other, name) &&
        carriesLapse(storage.getItem(other))
      ) {
        storage.removeItem(other);
      }
    }
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    const value: unknown = JSON.parse(raw);
    if (!lapsed(value, now)) return value;
    storage.removeItem(key);
    return undefined;
  } catch {
    // Storage the browser refuses, or a text that is not JSON, holds nothing.
    return undefined;
  }
}

/**
 * Keep one record of the owner's, in place of the owner's earlier record of
 * the same name. The records of every other owner stay as they are.
 */
export function writeTabRecord(
  owner: RecordOwner,
  name: string,
  record: object,
): void {
  try {
    tabStorage()?.setItem(recordKey(owner, name), JSON.stringify(record));
  } catch {
    // Nothing kept: the tab behaves as it would without the record.
  }
}

/** Remove the owner's record of one name from this tab. */
export function removeTabRecord(owner: RecordOwner, name: string): void {
  try {
    tabStorage()?.removeItem(recordKey(owner, name));
  } catch {
    // Storage the browser refuses holds nothing to remove.
  }
}
