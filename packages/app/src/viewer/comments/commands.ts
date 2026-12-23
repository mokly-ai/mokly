import { useCallback, useMemo, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { formFailure } from "../../components/form-failure";
import { failureAfterInput } from "../../settings/write";
import type { Write } from "../../settings/write";

/** What a composer reads of its own write. */
export type CommandWrite = Pick<
  Write,
  "around" | "error" | "sendable" | "working"
>;

/** One command that a composer sends. */
export interface Command {
  /** The whole request, which names the command: equal requests are one. */
  request: unknown;
  /** The write, with the `Idempotency-Key` of the command. */
  work: (key: string) => Promise<unknown>;
  /** What follows once the server confirmed the write. */
  done: () => void;
}

/**
 * The composers' writes, one for each target: a thread, or a new thread. They
 * outlive the composer that sent them, so a reader who opens a thread or
 * another tab during a write finds it still running, and cannot send it twice.
 */
export interface Commands {
  write: (target: string, sendable: boolean) => CommandWrite;
  /**
   * Send a target's command, unless one runs for it. A new command takes a
   * new `Idempotency-Key`. The same command after a refusal, such as at Try
   * again, takes the same key, so the server runs it at most once.
   */
  send: (target: string, command: Command) => void;
  /** Forget a refusal, once the reader empties the field. */
  clearError: (target: string) => void;
}

interface CommandState {
  working: boolean;
  error: ApiError | undefined;
}

const resting: CommandState = { working: false, error: undefined };

/** The writes of the composers under one screen of one publication. */
export function useCommands(scope: string): Commands {
  const [states, setStates] = useState<Readonly<Record<string, CommandState>>>(
    {},
  );
  const running = useRef(new Set<string>());
  const keys = useRef(new Map<string, { request: string; key: string }>());
  const set = useCallback(
    (name: string, state: CommandState) =>
      setStates((current) => ({ ...current, [name]: state })),
    [],
  );
  const send = useCallback(
    async (target: string, { request, work, done }: Command) => {
      const name = scope + "\n" + target;
      if (running.current.has(name)) return;
      running.current.add(name);
      set(name, { ...resting, working: true });
      const body = JSON.stringify(request);
      const known = keys.current.get(name);
      const key =
        known?.request === body ? known.key : globalThis.crypto.randomUUID();
      keys.current.set(name, { request: body, key });
      let state = resting;
      try {
        await work(key);
        keys.current.delete(name);
      } catch (caught) {
        state = { ...resting, error: asApiError(caught) ?? unexpectedError() };
      }
      running.current.delete(name);
      set(name, state);
      if (state.error === undefined) done();
    },
    [scope, set],
  );
  return useMemo(
    () => ({
      write(target, sendable) {
        const { working, error } = states[scope + "\n" + target] ?? resting;
        const shown = failureAfterInput(error, sendable);
        const { around } = formFailure({ pending: working, error: shown }, {});
        return { working, error: shown, sendable, around };
      },
      send: (target, command) => void send(target, command),
      clearError(target) {
        const name = scope + "\n" + target;
        if (!running.current.has(name)) set(name, resting);
      },
    }),
    [scope, states, send, set],
  );
}
