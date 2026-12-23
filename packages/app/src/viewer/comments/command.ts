import { useCallback, useMemo, useRef } from "react";

import { useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

/** A write that a retry must not repeat, with its `Idempotency-Key`. */
export interface Command {
  write: Write;
  /**
   * Send the command that `body` names. A new command takes a new key. The
   * same command after a refusal, such as at Try again, takes the same key,
   * so the server runs it at most once.
   */
  send: (body: string, work: (key: string) => Promise<unknown>) => void;
}

/** A new `Idempotency-Key`. */
function newKey(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * One command control's write: its wait and its refusal, as `useWrite` gives
 * them, and the key of the command that it sends. The key goes once the
 * server confirms the command, and a change of the text makes a new command.
 */
export function useCommand(done: () => void, sendable: boolean): Command {
  const write = useWrite(done, sendable);
  const keyed = useRef<{ key: string; body: string }>(undefined);
  const { run } = write;
  const send = useCallback(
    (body: string, work: (key: string) => Promise<unknown>) => {
      if (keyed.current?.body !== body) keyed.current = { key: newKey(), body };
      const { key } = keyed.current;
      void run(async () => {
        await work(key);
        keyed.current = undefined;
      });
    },
    [run],
  );
  return useMemo(() => ({ write, send }), [write, send]);
}
