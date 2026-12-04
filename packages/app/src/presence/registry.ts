/** What the registry keeps: a presence that starts and stops. */
export interface Presence {
  start: () => void;
  /** No holder holds the presence: the reader left the project's pages. */
  idle: () => void;
  stop: () => void;
}

/** One holder's presence, and the way to let it go. */
export interface HeldPresence<T extends Presence> {
  presence: T;
  release: () => void;
}

export interface PresenceRegistry<T extends Presence> {
  /** The presence of a project for a reader, held or still in its grace. */
  peek: (projectId: string, reader: string) => T | undefined;
  /** Hold the presence of a project for a reader, starting it if it is new. */
  acquire: (projectId: string, reader: string) => HeldPresence<T>;
}

interface Entry<T> {
  presence: T;
  holders: number;
  cancelStop?: () => void;
}

/**
 * One presence for each project and reader in the document. The layout route
 * of the project's pages holds it while the reader is on one of them. When the
 * last holder lets it go, the presence goes idle at once and stops after
 * `graceMs`, so an address that passes through another route, such as a
 * permalink that resolves to the project, keeps the same socket and people,
 * and the others see no leave and join.
 */
export function createPresenceRegistry<T extends Presence>(options: {
  make: (projectId: string, reader: string) => T;
  later: (delayMs: number, run: () => void) => () => void;
  graceMs: number;
}): PresenceRegistry<T> {
  const entries = new Map<string, Entry<T>>();
  const keyOf = (projectId: string, reader: string) =>
    JSON.stringify([projectId, reader]);

  return {
    peek: (projectId, reader) =>
      entries.get(keyOf(projectId, reader))?.presence,
    acquire(projectId, reader) {
      const key = keyOf(projectId, reader);
      let entry = entries.get(key);
      if (!entry) {
        entry = { presence: options.make(projectId, reader), holders: 0 };
        entries.set(key, entry);
        entry.presence.start();
      }
      const held = entry;
      held.holders += 1;
      held.cancelStop?.();
      held.cancelStop = undefined;
      let released = false;
      return {
        presence: held.presence,
        release() {
          if (released) return;
          released = true;
          held.holders -= 1;
          if (held.holders > 0) return;
          held.presence.idle();
          held.cancelStop = options.later(options.graceMs, () => {
            held.cancelStop = undefined;
            if (held.holders > 0 || entries.get(key) !== held) return;
            entries.delete(key);
            held.presence.stop();
          });
        },
      };
    },
  };
}
