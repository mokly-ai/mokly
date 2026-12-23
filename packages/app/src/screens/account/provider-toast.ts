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
  /** Remove the provider message, as each sign-in control does on a press. */
  clear: () => void;
}

/**
 * The entry screen's one provider message, in the toast that the app's root
 * mounts: the white card at the bottom centre with its tone icon. A new
 * message replaces the earlier one, so two never stack. A message that stays
 * belongs to this screen, so leaving the screen removes it.
 */
export function useProviderToast(): ProviderToast {
  const { toast, dismiss } = useToast();
  // The message shown, and whether it stays until the reader closes it.
  const shown = useRef<{ id: string; stays: boolean } | undefined>(undefined);
  const clear = useCallback(() => {
    if (shown.current !== undefined) dismiss(shown.current.id);
    shown.current = undefined;
  }, [dismiss]);
  const report = useCallback(
    (message: ToastOptions) => {
      clear();
      shown.current = {
        id: toast({ ...message, variant: "card" }),
        stays: message.duration === null,
      };
    },
    [clear, toast],
  );
  useEffect(() => {
    const held = shown;
    return () => {
      if (held.current?.stays) dismiss(held.current.id);
    };
  }, [dismiss]);
  return useMemo(() => ({ report, clear }), [report, clear]);
}
