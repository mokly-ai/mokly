import { useToast } from "@firna/ui/toast";
import type { ToastOptions } from "@firna/ui/toast";
import { useCallback, useEffect, useMemo, useRef } from "react";

/** How an entry screen reports what its provider controls were told. */
export interface ProviderToast {
  /**
   * Show one provider message in the app's toast stack, in place of the one
   * shown before it. A message with no `duration` closes after the stack's
   * five seconds; one with `duration: null` stays until the reader closes it.
   */
  report: (message: ToastOptions) => void;
  /**
   * Remove the provider message, as each sign-in control does on a press, and
   * call off the provider start of the latest press, so its late answer or
   * refusal changes nothing.
   */
  clear: () => void;
  /**
   * Clear for a provider press, then keep `callOff` as the way to call off its
   * start. The answer says whether that press is still the latest.
   */
  press: (callOff: () => void) => () => boolean;
}

/**
 * The entry screen's one provider message, in the toast that the app's root
 * mounts: the white card at the bottom centre with its tone icon. A new
 * message replaces the earlier one, so two never stack. A message that stays
 * belongs to this screen, so leaving the screen removes it.
 *
 * The latest press of a sign-in control decides where the tab goes and what
 * the toast says: Provider messages on account entry in
 * `docs/protocol/cloud/folio-chrome.md`.
 */
export function useProviderToast(): ProviderToast {
  const { toast, dismiss } = useToast();
  // The message shown, and whether it stays until the reader closes it.
  const shown = useRef<{ id: string; stays: boolean } | undefined>(undefined);
  // The provider start of the latest press, while no other press came after.
  const started = useRef<{ callOff: () => void } | undefined>(undefined);
  const remove = useCallback(() => {
    if (shown.current !== undefined) dismiss(shown.current.id);
    shown.current = undefined;
  }, [dismiss]);
  const clear = useCallback(() => {
    started.current?.callOff();
    started.current = undefined;
    remove();
  }, [remove]);
  const press = useCallback(
    (callOff: () => void) => {
      clear();
      const start = { callOff };
      started.current = start;
      return () => started.current === start;
    },
    [clear],
  );
  const report = useCallback(
    (message: ToastOptions) => {
      remove();
      shown.current = {
        id: toast({ ...message, variant: "card" }),
        stays: message.duration === null,
      };
    },
    [remove, toast],
  );
  useEffect(() => {
    const held = shown;
    return () => {
      if (held.current?.stays) dismiss(held.current.id);
    };
  }, [dismiss]);
  return useMemo(() => ({ report, clear, press }), [report, clear, press]);
}
