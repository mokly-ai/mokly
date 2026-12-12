/**
 * What this browser tab keeps for itself, as JSON under one key per record. A
 * page with no window, storage the browser refuses and a value that is not
 * JSON all keep nothing, and nothing throws: every record kept here is the
 * tab's convenience, never what a write depends on. Each owner of a record
 * parses what it reads, because the tab may hold a value of another shape.
 */

function tabStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** The value one key holds in this tab, or nothing. */
export function readTabRecord(key: string): unknown {
  let raw: string | null | undefined;
  try {
    raw = tabStorage()?.getItem(key);
  } catch {
    return undefined;
  }
  if (raw === null || raw === undefined) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    return value;
  } catch {
    return undefined;
  }
}

/** Keep one record in this tab, in place of any earlier one under its key. */
export function writeTabRecord(key: string, record: object): void {
  try {
    tabStorage()?.setItem(key, JSON.stringify(record));
  } catch {
    // Nothing kept: the tab behaves as it would without the record.
  }
}

/** Remove one record from this tab. */
export function removeTabRecord(key: string): void {
  try {
    tabStorage()?.removeItem(key);
  } catch {
    // Storage the browser refuses holds nothing to remove.
  }
}
