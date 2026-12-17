import { useCallback, useSyncExternalStore } from "react";

import { isLocalAddress } from "../navigation/local-path";

import type { AddStep } from "./add-flow";
import type { createLocalStore } from "./store";

type LocalStore = ReturnType<typeof createLocalStore>;

/** Where `/local` is: local mode's own address, for the steps of an add. */
export const localRoot = "/local";

/**
 * The key in a history entry's state that names the step of an add that the
 * entry shows. The address of every step is `/local`, so the entry's state is
 * what tells two steps apart, and Back returns to the entry before.
 */
const stepKey = "moklyLocalAdd";

/** The current entry's state, which the router keeps its own key in. */
function entryState(): object {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null ? state : {};
}

/** The step index that the current history entry names, if any. */
function entryStep(): number | undefined {
  if (typeof window === "undefined") return undefined;
  const index: unknown = Reflect.get(entryState(), stepKey);
  return typeof index === "number" ? index : undefined;
}

/**
 * Hear a traversal of the history entries. A step that this module writes
 * announces itself through the store once its entry exists.
 */
function subscribeEntries(listener: () => void): () => void {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
}

/**
 * Take a new history entry at `/local` for one step of an add, so Back
 * returns to the screen before it. Local mode's own pages are one route, so
 * the step's entry is written there. From another page, `enter` routes to
 * `/local`, and the router's entry takes the step once `/local` shows it.
 */
export function pushAddStep(
  store: LocalStore,
  step: AddStep,
  enter: (path: string) => void,
): void {
  const index = store.addStep(step);
  if (!isLocalAddress(window.location.pathname)) {
    store.hold(index);
    enter(localRoot);
    return;
  }
  window.history.pushState(
    { ...entryState(), [stepKey]: index },
    "",
    localRoot,
  );
  store.setStep(index, step);
}

/**
 * Change the step that the current entry shows, as a read that answers on
 * the step that started it does. Without a step entry, take one.
 */
export function showAddStep(
  store: LocalStore,
  step: AddStep,
  enter: (path: string) => void,
): void {
  const index = entryStep() ?? store.held();
  if (index === undefined) pushAddStep(store, step, enter);
  else store.setStep(index, step);
}

/**
 * At `/local`, give the router's entry the step that waits for it, so Back
 * and Forward find the step there.
 */
export function claimHeldStep(store: LocalStore): void {
  const index = store.held();
  if (index === undefined || entryStep() !== undefined) return;
  store.hold(undefined);
  window.history.replaceState(
    { ...entryState(), [stepKey]: index },
    "",
    window.location.href,
  );
  store.announce();
}

/**
 * The step of the add that the current history entry shows, or none: a
 * reload ends the add, because the store lives for the life of the page.
 */
export function useAddStep(store: LocalStore): AddStep | undefined {
  const subscribe = useCallback(
    (listener: () => void) => {
      const stopStore = store.subscribe(listener);
      const stopEntries = subscribeEntries(listener);
      return () => {
        stopStore();
        stopEntries();
      };
    },
    [store],
  );
  const read = useCallback(() => {
    const index = entryStep() ?? store.held();
    return index === undefined ? undefined : store.step(index);
  }, [store]);
  return useSyncExternalStore(subscribe, read, () => undefined);
}
