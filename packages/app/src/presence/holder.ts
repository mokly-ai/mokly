import type { HeldPresence, Presence, PresenceRegistry } from "./registry";

/**
 * What holds the presence of one project for every page of that project: the
 * layout route that the project's pages share. A page asks it to hold the
 * project's presence, and a page that leaves lets nothing go, so the next page
 * of the project, also one without a viewer, finds the same presence.
 */
export interface PresenceHolder<T extends Presence> {
  /** Hold the presence of a project for a reader until the holder lets go. */
  hold: (projectId: string, reader: string) => T;
  /** Let the held presence go, as the reader leaves the project's pages. */
  release: () => void;
}

/**
 * A holder over the document's registry. Holding another project or another
 * reader lets the earlier presence go, and the registry's grace applies when
 * the holder lets go.
 */
export function createPresenceHolder<T extends Presence>(
  registry: Pick<PresenceRegistry<T>, "acquire">,
): PresenceHolder<T> {
  let held: { key: string; presence: HeldPresence<T> } | undefined;
  return {
    hold(projectId, reader) {
      const key = JSON.stringify([projectId, reader]);
      if (held?.key !== key) {
        held?.presence.release();
        held = { key, presence: registry.acquire(projectId, reader) };
      }
      return held.presence.presence;
    },
    release() {
      held?.presence.release();
      held = undefined;
    },
  };
}
