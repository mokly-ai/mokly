/**
 * A reader's on-or-off choice, observable by React: Scroll together, or
 * Single-key shortcuts. A standalone shell keeps it in origin storage; an
 * embedded viewer keeps it in memory for its mount and never touches
 * storage. A missing, invalid or unreadable stored value means on, and a
 * refused write keeps the choice for the open document.
 */

/** One mount's on-or-off choice. */
export interface SwitchPreference {
  /** Whether the choice is on. */
  read(): boolean;
  /** Hear every change until the returned function is called. */
  subscribe(listener: () => void): () => void;
  /** Record the reader's choice. */
  write(on: boolean): void;
}

/** The slice of `Storage` that a stored choice uses. */
export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Only an exact `off` turns a stored choice off. */
export function parseSwitch(value: string | null | undefined): boolean {
  return value !== "off";
}

function switchPreference(
  initial: () => boolean,
  persist: (on: boolean) => void,
): SwitchPreference {
  const listeners = new Set<() => void>();
  let value: boolean | undefined;
  return {
    read: () => (value ??= initial()),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    write(on) {
      if (on === value) return;
      value = on;
      persist(on);
      for (const listener of [...listeners]) listener();
    },
  };
}

/**
 * A choice over origin storage under `key`, as `on` or `off`. `storage` is
 * called on each access because reaching for `localStorage` itself throws on
 * a blocked origin.
 */
export function storedSwitch(
  key: string,
  storage: () => PreferenceStorage | undefined,
): SwitchPreference {
  return switchPreference(
    () => {
      try {
        return parseSwitch(storage()?.getItem(key));
      } catch {
        return true;
      }
    },
    (on) => {
      try {
        storage()?.setItem(key, on ? "on" : "off");
      } catch {
        return;
      }
    },
  );
}

/** A choice kept in memory for one mount, on at first. */
export function memorySwitch(): SwitchPreference {
  return switchPreference(
    () => true,
    () => undefined,
  );
}
