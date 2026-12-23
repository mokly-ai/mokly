import { useToast } from "@firna/ui/toast";
import type { ToastOptions } from "@firna/ui/toast";
import { useCallback, useMemo, useRef } from "react";

/** One press of a sign-in control on the entry screen. */
export interface EntryPress {
  /** Whether no sign-in control was pressed after this one. */
  latest: () => boolean;
  /**
   * Send this press's request. A refusal or a failure ends the press without
   * leaving: when it is the latest press, the page held for an earlier press
   * opens.
   */
  send: (request: () => Promise<void>) => Promise<void>;
  /**
   * The API accepted this email or password press, and `page` opens what
   * follows. It opens at once while this is the latest press or the latest
   * press ended without leaving. It waits while a newer press waits, and it
   * is dropped once a newer press's trip left.
   */
  opens: (page: () => void) => void;
  /** This provider press's trip left, so no held page opens. */
  left: () => void;
}

/** How the entry screen's sign-in controls press, and what they report. */
export interface EntryPresses {
  /**
   * Press a sign-in control: remove the provider message, and call off the
   * press before it with the `callOff` that press gave, so its control rests
   * and its refusal says nothing. `callOff` is this press's own.
   */
  press: (callOff: () => void) => EntryPress;
  /**
   * Show one provider message in the app's toast stack, in place of the one
   * shown before it. A message with no `duration` closes after the stack's
   * five seconds; one with `duration: null` stays until the reader closes it.
   */
  report: (message: ToastOptions) => void;
  /** Remove the provider message, and call nothing off. */
  dismiss: () => void;
}

/** One press as the owner keeps it: its call-off, and what became of it. */
interface Pressed {
  callOff: () => void;
  outcome: "waits" | "ended" | "left";
}

/**
 * The entry screen's presses and its one provider message, in the toast that
 * the app's root mounts: the white card at the bottom centre with its tone
 * icon. A new message replaces the earlier one, so two never stack.
 *
 * The latest press of a sign-in control decides where the tab goes and what
 * the toast says. An email link or a password sign-in that the API accepted
 * after a newer press is held until that press ends, because the API keeps
 * the link it sent and the session it set: Provider messages on account entry
 * in `docs/protocol/cloud/folio-chrome.md`.
 */
export function useEntryPresses(): EntryPresses {
  const { toast, dismiss: dismissToast } = useToast();
  const shown = useRef<string | undefined>(undefined);
  const last = useRef<Pressed | undefined>(undefined);
  // The page of an earlier press that the API accepted, while a newer waits.
  const held = useRef<(() => void) | undefined>(undefined);

  const dismiss = useCallback(() => {
    if (shown.current !== undefined) dismissToast(shown.current);
    shown.current = undefined;
  }, [dismissToast]);
  const report = useCallback(
    (message: ToastOptions) => {
      dismiss();
      shown.current = toast({ ...message, variant: "card" });
    },
    [dismiss, toast],
  );
  const press = useCallback(
    (callOff: () => void): EntryPress => {
      last.current?.callOff();
      dismiss();
      const mine: Pressed = { callOff, outcome: "waits" };
      last.current = mine;
      const latest = () => last.current === mine;
      const open = (page: () => void) => {
        held.current = undefined;
        page();
      };
      return {
        latest,
        send: async (request) => {
          try {
            await request();
          } catch (error) {
            if (latest()) {
              mine.outcome = "ended";
              if (held.current !== undefined) open(held.current);
            }
            throw error;
          }
        },
        opens: (page) => {
          const now = last.current;
          if (now === mine || now?.outcome === "ended") open(page);
          else if (now?.outcome === "waits") held.current = page;
        },
        left: () => {
          if (!latest()) return;
          mine.outcome = "left";
          held.current = undefined;
        },
      };
    },
    [dismiss],
  );
  return useMemo(() => ({ press, report, dismiss }), [press, report, dismiss]);
}
