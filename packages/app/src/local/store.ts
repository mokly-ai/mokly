import type {
  DesktopLocalBridge,
  HostState,
  LocalRepositories,
} from "../../../desktop/src/local-bridge";
import { createRequestSequence } from "../data/request-sequence";

import type { AddStep } from "./add-flow";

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

/**
 * One store follows a bridge for the life of the app page: the repositories
 * with their hosts, and the steps of the add in progress, one for each
 * history entry that an add took.
 */
export function createLocalStore(bridge: DesktopLocalBridge) {
  let snapshot: LocalRepositories | undefined;
  const steps: AddStep[] = [];
  let held: number | undefined;
  let watching = false;
  const listeners = new Set<() => void>();
  const events = new Map<string, HostState>();
  const reads = createRequestSequence();

  function announce() {
    for (const listener of listeners) listener();
  }

  function publish(repositories: LocalRepositories) {
    snapshot = withHostEvents(repositories, events);
    announce();
  }

  return {
    getSnapshot: () => snapshot,
    /** Tell the store's readers that what they read changed. */
    announce,
    /** The step that one history entry of an add shows. */
    step: (index: number): AddStep | undefined => steps[index],
    /**
     * Keep a step for a new history entry, and give the entry's index. The
     * caller announces it with `setStep` once the entry exists.
     */
    addStep(step: AddStep): number {
      steps.push(step);
      return steps.length - 1;
    },
    /**
     * The step that waits for the entry the router takes for `/local`, when
     * an add leads there from outside local mode, or none.
     */
    held: () => held,
    /** Keep a step until `/local` shows its entry, or let it go. */
    hold(index: number | undefined) {
      held = index;
    },
    /** Change what one history entry of an add shows. */
    setStep(index: number, step: AddStep) {
      steps[index] = step;
      announce();
    },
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
