import { useSyncExternalStore } from "react";

import {
  useAddressPathname,
  useAddressSearch,
  writeAddress,
} from "../navigation/address";
import { isLocalAddress } from "../navigation/local-path";

import type { AddStep } from "./add-flow";
import type { createLocalStore } from "./store";

type LocalStore = ReturnType<typeof createLocalStore>;

/** Where `/local` is: local mode's own address, for the steps of an add. */
export const localRoot = "/local";

/**
 * The query key that names the step of an add that an entry at `/local`
 * shows. The query is the app's own, so the key reaches the address owner on
 * every move, and a replace by the router keeps it.
 */
const addKey = "add";

/**
 * The start of every key that this page load writes, made at its first step.
 * No earlier load can have written it, so a key that a reload left in an
 * older entry names no step that this load keeps: a reload ends the add.
 */
let pageLoad: string | undefined;
let written = 0;

/** A key for a new step, which no other step of any page load has. */
function newStepKey(): string {
  pageLoad ??= Array.from(globalThis.crypto.getRandomValues(new Uint8Array(4)))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  written += 1;
  return `${pageLoad}-${written}`;
}

/** The address of the step with `key`. */
function stepAddress(key: string): string {
  return `${localRoot}?${new URLSearchParams({ [addKey]: key }).toString()}`;
}

/**
 * The key of the step that an address names: the `add` key of the query at
 * `/local` exactly, or none.
 */
export function addStepKey(
  pathname: string,
  search: string,
): string | undefined {
  if (pathname !== localRoot) return undefined;
  return new URLSearchParams(search).get(addKey) ?? undefined;
}

/** The key that the current address names, when the store keeps its step. */
function shownKey(store: LocalStore): string | undefined {
  const key = addStepKey(window.location.pathname, window.location.search);
  return key !== undefined && store.step(key) !== undefined ? key : undefined;
}

/**
 * Take a new history entry for one step of an add, at its own address, so
 * Back returns to the screen before it. Local mode's own pages are one route,
 * so there the address is written, and the router's state stays. From
 * another page, `enter` routes to the step's address.
 */
export function pushAddStep(
  store: LocalStore,
  step: AddStep,
  enter: (path: string) => void,
): void {
  const key = newStepKey();
  store.setStep(key, step);
  const address = stepAddress(key);
  if (isLocalAddress(window.location.pathname)) writeAddress(address, false);
  else enter(address);
}

/**
 * Change the step that the current address names, as a read that answers on
 * the step that started it does. With no step in the address, take one.
 */
export function showAddStep(
  store: LocalStore,
  step: AddStep,
  enter: (path: string) => void,
): void {
  const key = shownKey(store);
  if (key === undefined) pushAddStep(store, step, enter);
  else store.setStep(key, step);
}

/** The step of an add that the address shows, with the key that names it. */
export interface ShownAddStep {
  key: string;
  step: AddStep;
}

/**
 * The step of the add that the current address names, or none. A key that
 * names no step that the store keeps shows none: the store lives for the
 * life of the page, so a reload ends the add.
 */
export function useAddStep(store: LocalStore): ShownAddStep | undefined {
  const key = addStepKey(useAddressPathname(), useAddressSearch());
  const step = useSyncExternalStore(
    store.subscribe,
    () => (key === undefined ? undefined : store.step(key)),
    () => undefined,
  );
  return key === undefined || step === undefined ? undefined : { key, step };
}
