import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { Drafts } from "./content";

type Texts = Readonly<Record<string, string>>;

const none: Texts = {};

/**
 * The drafts of the last shown screen. They live outside the viewer, so a
 * reader who opens a full page over it, such as Settings on a phone, and
 * comes back still has the text.
 */
let held: { scope: string; texts: Texts } = { scope: "", texts: none };
const listeners = new Set<() => void>();

function hold(scope: string, texts: Texts): void {
  held = { scope, texts };
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The drafts of the shown screen, one for each target. `scope` names the
 * reader, the publication and the screen, and a change of it drops the drafts.
 * A write that ends after such a change leaves the drafts of the new one.
 */
export function useDrafts(scope: string): Drafts {
  const now = useSyncExternalStore(
    listen,
    () => held,
    () => held,
  );
  const texts = now.scope === scope ? now.texts : none;
  const shown = useRef(scope);
  shown.current = scope;
  const set = useCallback(
    (target: string, text: string) => {
      if (shown.current !== scope) return;
      const known = held.scope === scope ? held.texts : none;
      hold(scope, { ...known, [target]: text });
    },
    [scope],
  );
  const clear = useCallback(() => {
    if (shown.current === scope) hold(scope, none);
  }, [scope]);
  return useMemo(
    () => ({
      text: (target) => texts[target] ?? "",
      set,
      unsent: Object.values(texts).some((text) => text.trim().length > 0),
      clear,
    }),
    [texts, set, clear],
  );
}

/** The time that the ages count from, a minute at a time. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
