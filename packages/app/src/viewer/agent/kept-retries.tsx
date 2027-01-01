import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { canRetry } from "../../api/form-error";
import type { AgentFollowState } from "../../data/agent-follow-state";
import type { SessionState } from "../../session/context";

import type { SentMessage } from "./message-context";
import { lostAnswer, stopAfter, unsent } from "./retry-rest";
import type { KeptRetry } from "./retry-rest";

/** The refusals of retries that a Stop ended. */
const endedByStop = new WeakSet<ApiError>();

/**
 * Whether a refusal came to the last message of a retry that a Stop ended. No
 * message is then left that the composer could send again.
 */
export function endedRetry(error: ApiError): boolean {
  return endedByStop.has(error);
}

/** The retries of one reader, by their branch and session. */
interface KeptRetries {
  /** Every retry, as a new map after each change. */
  all: () => ReadonlyMap<string, KeptRetry>;
  set: (key: string, retry: KeptRetry | undefined) => void;
  /** The sequence of the newest stop event that this window read of each session. */
  stops: Map<string, number>;
  subscribe: (changed: () => void) => () => void;
}

function keptRetries(): KeptRetries {
  let held: ReadonlyMap<string, KeptRetry> = new Map();
  const listeners = new Set<() => void>();
  return {
    all: () => held,
    set(key, retry) {
      const next = new Map(held);
      if (retry) next.set(key, retry);
      else next.delete(key);
      held = next;
      for (const changed of listeners) changed();
    },
    stops: new Map(),
    subscribe(changed) {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
  };
}

/**
 * The retries of each reader. They live outside React, because the browser's
 * Back can mount the whole app again, with its root layout.
 */
const byReader = new Map<string, KeptRetries>();

function retriesOf(reader: string): KeptRetries {
  const kept = byReader.get(reader) ?? keptRetries();
  byReader.set(reader, kept);
  return kept;
}

const Context = createContext<KeptRetries | undefined>(undefined);

/**
 * Gives the signed-in reader's retries of failed turns, which stay until a
 * reload: a press on another thread and the browser's Back replace the viewer
 * below. They go after a sign-out and for another reader. A retry that still
 * runs then ends without a place to keep its rest.
 */
export function KeptRetriesScope({
  session,
  children,
}: {
  session: SessionState;
  children: ReactNode;
}) {
  const { status } = session;
  const reader = status === "signed-in" ? session.session.user.id : undefined;
  useEffect(() => {
    // While the session loads, the reader of before can still be the one.
    if (status === "signed-out") byReader.clear();
    if (reader === undefined) return;
    for (const other of byReader.keys())
      if (other !== reader) byReader.delete(other);
  }, [status, reader]);
  return (
    <Context.Provider
      value={reader === undefined ? undefined : retriesOf(reader)}
    >
      {children}
    </Context.Provider>
  );
}

/** The retries of the sessions of one branch. */
export interface BranchRetries {
  /** Whether a retry of the session runs now, in this viewer or an earlier one. */
  runs: (sessionId: string) => boolean;
  /**
   * The messages that the session's retry left to send, or nothing: while it
   * runs, so that the composer of a later viewer stays free, and until a read
   * got the whole log, because only that says which of them went since.
   */
  rest: (sessionId: string) => readonly SentMessage[] | undefined;
  /**
   * Run a retry of `messages`. `send` calls `taken` after each message that
   * Mokly took, with those after it and the sequence of its event, and goes on
   * only while it answers true. A refusal that the same messages would meet
   * again forgets the rest, as a Stop does, and every other one keeps it. Each
   * refusal still fails the work.
   */
  run: (
    sessionId: string,
    messages: readonly SentMessage[],
    send: (
      taken: (rest: readonly SentMessage[], sequence: number) => boolean,
    ) => Promise<void>,
  ) => Promise<void>;
  /**
   * End the session's running retry, also one of an earlier viewer, after the
   * message that is on its way, and forget those after it. A rest that waits for
   * the reader's Try again stays. A stop event of the log after the retry's first
   * message does the same, because another window can press Stop.
   */
  stop: (sessionId: string) => void;
}

/**
 * The retries of the branch of `scope`, which `KeptRetriesScope` keeps. Outside
 * it, the caller alone keeps them. `follow` holds the log that the tab shows.
 */
export function useBranchRetries(
  scope: string,
  follow: AgentFollowState | undefined,
): BranchRetries {
  const [own] = useState(keptRetries);
  const kept = useContext(Context) ?? own;
  const all = useSyncExternalStore(kept.subscribe, kept.all, kept.all);
  const key = useCallback(
    (sessionId: string) => JSON.stringify([scope, sessionId]),
    [scope],
  );
  const log = follow?.events;
  const readId = follow?.settled?.session.id;
  const eventsOf = useCallback(
    (sessionId: string) =>
      log?.sessionId === sessionId && log.state.status === "ready"
        ? log.state.value
        : undefined,
    [log],
  );

  // Before the log shows the stop, so that no message goes after the reader sees it.
  useLayoutEffect(() => {
    if (log?.state.status !== "ready") return;
    const stop = log.state.value.findLast(({ kind }) => kind === "stop");
    const place = key(log.sessionId);
    // The first read of a later viewer can end before the newest stop event.
    if (stop && stop.sequence > (kept.stops.get(place) ?? 0))
      kept.stops.set(place, stop.sequence);
  }, [kept, key, log]);

  // The log gives the place of a message whose answer was lost, as the answer
  // would. A stop event that a later read adds then ended other work.
  const settled = follow?.settled;
  useLayoutEffect(() => {
    if (log?.state.status !== "ready") return;
    const place = key(log.sessionId);
    const retry = all.get(place);
    const sequence = retry && lostAnswer(retry, log.state.value);
    if (!retry?.refusal || sequence === undefined) return;
    const start = retry.taken[0] ?? sequence;
    if ((kept.stops.get(place) ?? 0) < start)
      kept.set(place, {
        ...retry,
        rest: retry.rest.slice(1),
        taken: [...retry.taken, sequence],
        refusal: undefined,
      });
    // The rest of a log that is not whole yet can show a later send.
    else if (stopAfter(settled?.events, start)) {
      endedByStop.add(retry.refusal);
      kept.set(place, undefined);
    }
  }, [kept, key, all, log, settled]);

  const run = useCallback<BranchRetries["run"]>(
    async (sessionId, messages, send) => {
      const place = key(sessionId);
      let retry: KeptRetry = {
        rest: messages,
        runs: true,
        // A later viewer can show a part of the log that ends before a known stop.
        after: Math.max(
          eventsOf(sessionId)?.at(-1)?.sequence ?? 0,
          kept.stops.get(place) ?? 0,
        ),
        taken: [],
        stopped: false,
      };
      const stopped = () =>
        kept.all().get(place)?.stopped === true ||
        // An earlier stop event ended something else, not this retry.
        (kept.stops.get(place) ?? 0) > (retry.taken[0] ?? Infinity);
      kept.set(place, retry);
      try {
        await send((rest, sequence) => {
          retry = { ...retry, rest, taken: [...retry.taken, sequence] };
          const goes = !stopped();
          kept.set(place, goes && rest.length > 0 ? retry : undefined);
          return goes;
        });
      } catch (caught) {
        const refused = asApiError(caught) ?? unexpectedError();
        const ended = stopped();
        if (ended) endedByStop.add(refused);
        const over = ended || !canRetry(refused);
        kept.set(
          place,
          over ? undefined : { ...retry, runs: false, refusal: refused },
        );
        throw refused;
      }
    },
    [kept, key, eventsOf],
  );
  const stop = useCallback<BranchRetries["stop"]>(
    (sessionId) => {
      const retry = kept.all().get(key(sessionId));
      if (retry?.runs) kept.set(key(sessionId), { ...retry, stopped: true });
    },
    [kept, key],
  );

  return useMemo(
    () => ({
      runs: (sessionId) => kept.all().get(key(sessionId))?.runs === true,
      rest: (sessionId) => {
        const retry = all.get(key(sessionId));
        // The answer to a send also makes a log ready, with that message alone.
        const events = readId === sessionId ? eventsOf(sessionId) : undefined;
        if (!retry || retry.runs || !events) return undefined;
        const rest = unsent(retry, events);
        return rest.length > 0 ? rest : undefined;
      },
      run,
      stop,
    }),
    [kept, all, key, readId, eventsOf, run, stop],
  );
}
