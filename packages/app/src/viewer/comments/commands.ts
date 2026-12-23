import { useEffect, useMemo, useSyncExternalStore } from "react";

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
  /**
   * What the reader sends: the text and the part that they picked. Commands
   * with equal intents are one command, also when the stage changed since.
   */
  intent: unknown;
  /** The write, with the `Idempotency-Key` of the command. */
  work: (key: string) => Promise<unknown>;
  /** What follows once the server confirmed the write. */
  done: () => void;
}

/**
 * The composers' writes, one for each target: a thread, or a new thread. They
 * outlive the composer that sent them and the viewer, so a reader who opens a
 * thread, another tab or a page over the viewer during a write finds it still
 * running, and cannot send it twice.
 */
export interface Commands {
  write: (target: string, sendable: boolean) => CommandWrite;
  /**
   * Send a target's command, unless one runs for it. A new command takes a
   * new `Idempotency-Key`. The same command after a refusal, such as at Try
   * again, sends its first request with the same key, so the server runs it at
   * most once.
   */
  send: (target: string, command: Command) => void;
  /** Forget a refusal, once the reader empties the field. */
  clearError: (target: string) => void;
}

/** A command that the server did not confirm yet. */
interface SentCommand {
  scope: string;
  intent: string;
  key: string;
  /** The first request, which each retry sends again. */
  work: Command["work"];
  working: boolean;
  error: ApiError | undefined;
}

let sent: ReadonlyMap<string, SentCommand> = new Map();
const listeners = new Set<() => void>();
const read = () => sent;

function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function hold(name: string, command: SentCommand | undefined): void {
  const next = new Map(sent);
  if (command === undefined) next.delete(name);
  else next.set(name, command);
  sent = next;
  for (const listener of [...listeners]) listener();
}

const nameOf = (scope: string, target: string) => scope + "\n" + target;

async function send(
  scope: string,
  target: string,
  { intent, work, done }: Command,
): Promise<void> {
  const name = nameOf(scope, target);
  const known = sent.get(name);
  if (known?.working) return;
  const text = JSON.stringify(intent);
  const command: SentCommand = {
    ...(known?.intent === text
      ? known
      : { scope, intent: text, key: globalThis.crypto.randomUUID(), work }),
    working: true,
    error: undefined,
  };
  hold(name, command);
  try {
    await command.work(command.key);
  } catch (caught) {
    const error = asApiError(caught) ?? unexpectedError();
    hold(name, { ...command, working: false, error });
    return;
  }
  hold(name, undefined);
  done();
}

/**
 * The writes of the composers under one screen of one publication. A change of
 * the screen forgets the refused commands of the last one, whose drafts go too.
 */
export function useCommands(scope: string): Commands {
  const now = useSyncExternalStore(listen, read, read);
  useEffect(() => {
    for (const [name, command] of sent)
      if (command.scope !== scope && !command.working) hold(name, undefined);
  }, [scope]);
  return useMemo(
    () => ({
      write(target, sendable) {
        const { working = false, error } = now.get(nameOf(scope, target)) ?? {};
        const shown = failureAfterInput(error, sendable);
        const { around } = formFailure({ pending: working, error: shown }, {});
        return { working, error: shown, sendable, around };
      },
      send: (target, command) => void send(scope, target, command),
      clearError(target) {
        const name = nameOf(scope, target);
        const known = sent.get(name);
        if (known !== undefined && !known.working)
          hold(name, { ...known, error: undefined });
      },
    }),
    [scope, now],
  );
}
