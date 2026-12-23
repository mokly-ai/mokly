import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";

/** The value of the shown screen, and how its own writes change it. */
export interface Scoped<Value> {
  value: Value;
  /** Change the value, unless another screen shows by now. */
  change: (next: (current: Value) => Value) => void;
}

/**
 * One value of the last shown screen, such as its drafts. It lives outside the
 * viewer, so a reader who opens a full page over it, such as Settings on a
 * phone, and comes back still has the value. The scope names the reader, the
 * publication and the screen, and a change of it drops the value. A write that
 * ends after such a change leaves the value of the new screen.
 */
export function scopedStore<Value>(
  empty: Value,
): (scope: string) => Scoped<Value> {
  let held = { scope: "", value: empty };
  let shown = "";
  const listeners = new Set<() => void>();
  const read = () => held;
  const listen = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return function useScoped(scope) {
    const now = useSyncExternalStore(listen, read, read);
    useLayoutEffect(() => {
      shown = scope;
    }, [scope]);
    const change = useCallback(
      (next: (current: Value) => Value) => {
        if (shown !== scope) return;
        const value = next(held.scope === scope ? held.value : empty);
        held = { scope, value };
        for (const listener of [...listeners]) listener();
      },
      [scope],
    );
    return { value: now.scope === scope ? now.value : empty, change };
  };
}
