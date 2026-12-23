import { useMemo } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import { formFailure } from "../../components/form-failure";
import { failureAfterInput } from "../../settings/write";
import type { Write } from "../../settings/write";

import { useHeldDrafts } from "./drafts";
import type { HeldDrafts, SentCommand } from "./drafts";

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
 * The composers' writes, one for each target: a thread, or a new thread. Each
 * stands beside its draft and lives as long. So a reader who opens a thread,
 * another tab or a page over the viewer during a write finds it still running,
 * and a draft that comes back after a refusal still has its request.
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

type Change = (next: (current: HeldDrafts) => HeldDrafts) => void;

const withSent = (
  now: HeldDrafts,
  target: string,
  command: SentCommand | undefined,
): HeldDrafts => ({ ...now, sent: { ...now.sent, [target]: command } });

async function send(
  change: Change,
  target: string,
  { intent, work, done }: Command,
): Promise<void> {
  const text = JSON.stringify(intent);
  let sending: SentCommand | undefined;
  change((now) => {
    const known = now.sent[target];
    if (known?.working) return now;
    sending = {
      ...(known?.intent === text
        ? known
        : { intent: text, key: globalThis.crypto.randomUUID(), work }),
      working: true,
      error: undefined,
    };
    return withSent(now, target, sending);
  });
  if (sending === undefined) return;
  const command: SentCommand = sending;
  /** End the command, unless its draft is gone by now. */
  const settle = (next: SentCommand | undefined) => {
    let held = false;
    change((now) => {
      held = now.sent[target]?.key === command.key;
      return held ? withSent(now, target, next) : now;
    });
    return held;
  };
  try {
    await command.work(command.key);
  } catch (caught) {
    const error = asApiError(caught) ?? unexpectedError();
    settle({ ...command, working: false, error });
    return;
  }
  if (settle(undefined)) done();
}

/** The writes of the composers under the screen that `scope` names. */
export function useCommands(scope: string): Commands {
  const { value, change } = useHeldDrafts(scope);
  const { sent } = value;
  return useMemo(
    () => ({
      write(target, sendable) {
        const { working = false, error } = sent[target] ?? {};
        const shown = failureAfterInput(error, sendable);
        const { around } = formFailure({ pending: working, error: shown }, {});
        return { working, error: shown, sendable, around };
      },
      send: (target, command) => void send(change, target, command),
      clearError: (target) =>
        change((now) => {
          const known = now.sent[target];
          return known === undefined || known.working
            ? now
            : withSent(now, target, { ...known, error: undefined });
        }),
    }),
    [sent, change],
  );
}
