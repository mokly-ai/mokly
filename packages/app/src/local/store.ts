import type {
  DesktopLocalBridge,
  HostState,
  LocalRepositories,
} from "../../../desktop/src/local-bridge";
import { createRequestSequence } from "../data/request-sequence";

function withHostEvents(
  snapshot: LocalRepositories,
  events: ReadonlyMap<string, HostState>,
): LocalRepositories {
  return {
    ...snapshot,
    repositories: snapshot.repositories.map((repository) => ({
      ...repository,
      checkouts: repository.checkouts.map((checkout) => {
        const host = events.get(checkout.id);
        return host === undefined ? checkout : { ...checkout, host };
      }),
    })),
  };
}

/** One store follows a bridge for the life of the app page. */
export function createLocalStore(bridge: DesktopLocalBridge) {
  let snapshot: LocalRepositories | undefined;
  let watching = false;
  const listeners = new Set<() => void>();
  const events = new Map<string, HostState>();
  const reads = createRequestSequence();

  function publish(repositories: LocalRepositories) {
    snapshot = withHostEvents(repositories, events);
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async refresh() {
      if (!watching) {
        watching = true;
        // The invoke reply and the event can arrive in either order.
        bridge.onHostState((id, state) => {
          events.set(id, state);
          if (snapshot) publish(snapshot);
        });
      }
      const mayAnswer = reads.next();
      const repositories = await bridge.repositories();
      if (mayAnswer()) publish(repositories);
    },
  };
}

const stores = new WeakMap<
  DesktopLocalBridge,
  ReturnType<typeof createLocalStore>
>();

/** Route and switcher share the same event subscription and repository state. */
export function localStore(bridge: DesktopLocalBridge) {
  const existing = stores.get(bridge);
  if (existing) return existing;
  const store = createLocalStore(bridge);
  stores.set(bridge, store);
  return store;
}
