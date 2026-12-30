import { useCallback, useEffect, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";

import { createRequestSequence } from "./request-sequence";
import {
  resourceInvalidationVersion,
  useResourceInvalidationVersions,
} from "./resource-invalidation";
import { resourceForKey } from "./resource-key";

/** What a screen knows about one loaded thing. */
export type Resource<T> =
  | { status: "loading" }
  | {
      status: "ready";
      value: T;
      /** A newer read of the same thing runs, and the value waits for it. */
      refreshing?: boolean;
    }
  | { status: "error"; error: ApiError };

/** The request key that owns a held resource state. */
export interface KeyedResource<T> {
  key: string;
  state: Resource<T>;
}

/** The last answers of a read, each by what it is of. */
export interface KeptAnswers<T> {
  get: (key: string) => T | undefined;
  set: (key: string, value: T) => void;
  delete: (key: string) => void;
}

/** Where a read keeps its last answer. */
export interface KeptAnswer<T> {
  answers: KeptAnswers<T>;
  /**
   * What the kept answer is of: the request key, or less than it where a part
   * of the request key only refines the answer.
   */
  key: string;
}

/** How a read reuses an earlier answer. */
export interface ResourceOptions<T> {
  /**
   * Default true. False reuses the held settled state only on re-enable, for
   * an immutable read that another read temporarily disables.
   */
  reloadOnEnable?: boolean;
  /**
   * The last answer of this read, held by an owner that outlives the screen. A
   * screen that opens again shows the kept answer, marked refreshing, while
   * its read runs. A failed read forgets the kept answer.
   */
  kept?: KeptAnswer<T>;
}

/** Static keys or keys derived from the loaded value. */
export type ResourceScopes<T> =
  readonly string[] | ((value: T) => readonly string[]);

/**
 * The state a read starts from. A value already read for the same key stays
 * while the read refreshes it, so an invalidation or a reload never takes
 * away what the reader is working on. A new key, a failure and a first read
 * start from loading.
 */
export function startRead<T>(
  current: Resource<T>,
  sameKey: boolean,
): Resource<T> {
  return sameKey && current.status === "ready"
    ? { status: "ready", value: current.value, refreshing: true }
    : { status: "loading" };
}

/** What a loading read shows: the kept answer of its key, when it has one. */
export function keptWhileLoading<T>(
  state: Resource<T>,
  kept: T | undefined,
): Resource<T> {
  return state.status === "loading" && kept !== undefined
    ? { status: "ready", value: kept, refreshing: true }
    : state;
}

/** Whether a newer read of a value that is on screen runs. */
export function isRefreshing<T>(resource: Resource<T> | undefined): boolean {
  return resource?.status === "ready" && resource.refreshing === true;
}

/**
 * Load one thing for a screen, keeping its loading, ready and typed error
 * states separate so every surface can render the state it is actually in.
 * A refresh of the same key keeps the ready value and marks it refreshing;
 * a refresh that fails is an error, as a failed first read is. A value that
 * the screen stores with `set` ends every read already in flight, so an older
 * answer never replaces it.
 */
export function useResource<T>(
  load: () => Promise<T>,
  key: string,
  enabled = true,
  scopes: ResourceScopes<T> = [],
  options: ResourceOptions<T> = {},
): KeyedResource<T> & { reload: () => void; set: (value: T) => void } {
  const [held, setHeld] = useState<KeyedResource<T>>({
    key,
    state: { status: "loading" },
  });
  const [attempt, setAttempt] = useState(0);
  const completed = useRef<
    { key: string; attempt: number; invalidation: number } | undefined
  >(undefined);
  const reloadOnEnable = options.reloadOnEnable ?? true;
  const keptAnswers = options.kept?.answers;
  const keptKey = options.kept?.key ?? key;
  const versions = useResourceInvalidationVersions();
  // The loader closes over whatever the screen is showing now, and is rebuilt
  // every render; the key is what says which thing is being loaded, so it is
  // the key that decides when to load again. The ref is written after the
  // commit rather than during the render, because a render may be thrown away.
  const latest = useRef(load);
  const latestScopes = useRef(scopes);
  const activeScopes = useRef<readonly string[]>(
    typeof scopes === "function" ? [] : scopes,
  );
  // The key the value on screen was read for, and the key being shown now:
  // only a read of the same key may keep that value.
  const readFor = useRef<string | undefined>(undefined);
  const latestKey = useRef(key);
  // Only the newest read may answer. A read whose effect is cleaned up, and
  // every read in flight when the screen stores a value, such as a write's
  // answer, lose their turn, so an older answer never replaces a newer one.
  const [reads] = useState(createRequestSequence);
  useEffect(() => {
    latest.current = load;
    latestScopes.current = scopes;
    latestKey.current = key;
  });
  const invalidation = resourceInvalidationVersion(
    versions,
    activeScopes.current,
  );

  useEffect(() => {
    if (!enabled) return;
    const last = completed.current;
    if (
      !reloadOnEnable &&
      last?.key === key &&
      last.attempt === attempt &&
      last.invalidation === invalidation
    )
      return;
    const mayAnswer = reads.next();
    completed.current = undefined;
    const sameKey = readFor.current === key;
    setHeld((current) => ({
      key,
      state: startRead(resourceForKey(key, current), sameKey),
    }));
    latest
      .current()
      .then((value) => {
        if (!mayAnswer()) return;
        const configured = latestScopes.current;
        activeScopes.current =
          typeof configured === "function" ? configured(value) : configured;
        readFor.current = key;
        completed.current = { key, attempt, invalidation };
        keptAnswers?.set(keptKey, value);
        setHeld({ key, state: { status: "ready", value } });
      })
      .catch((caught: unknown) => {
        if (!mayAnswer()) return;
        completed.current = { key, attempt, invalidation };
        keptAnswers?.delete(keptKey);
        setHeld({
          key,
          state: {
            status: "error",
            error: asApiError(caught) ?? unexpectedError(),
          },
        });
      });
    return () => reads.invalidate();
  }, [
    attempt,
    key,
    enabled,
    invalidation,
    reloadOnEnable,
    reads,
    keptAnswers,
    keptKey,
  ]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const set = useCallback(
    (value: T) => {
      reads.invalidate();
      const configured = latestScopes.current;
      activeScopes.current =
        typeof configured === "function" ? configured(value) : configured;
      // Another key's manual value replaces the held settled read.
      if (completed.current?.key !== latestKey.current) {
        completed.current = undefined;
      }
      readFor.current = latestKey.current;
      keptAnswers?.set(keptKey, value);
      setHeld({ key: latestKey.current, state: { status: "ready", value } });
    },
    [reads, keptAnswers, keptKey],
  );
  const state = keptWhileLoading(
    resourceForKey(key, held),
    keptAnswers?.get(keptKey),
  );
  return { key: held.key, state, reload, set };
}
