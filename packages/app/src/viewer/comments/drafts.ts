import { useCallback, useEffect, useState } from "react";

import type { ThreadAnchor } from "../../data/comments";
import type { ViewerSelection } from "../host";

import type { Drafts } from "./content";

/**
 * The drafts of the shown screen, one for each target, which a change of the
 * screen or of the publication drops.
 */
export function useDrafts(scope: string): Drafts {
  const [held, setHeld] = useState<{
    scope: string;
    texts: Readonly<Record<string, string>>;
  }>({ scope, texts: {} });
  const texts = held.scope === scope ? held.texts : {};
  const set = useCallback(
    (target: string, text: string) =>
      setHeld((current) => ({
        scope,
        texts: {
          ...(current.scope === scope ? current.texts : {}),
          [target]: text,
        },
      })),
    [scope],
  );
  const clear = useCallback(() => setHeld({ scope, texts: {} }), [scope]);
  return {
    text: (target) => texts[target] ?? "",
    set,
    unsent: Object.values(texts).some((text) => text.trim().length > 0),
    clear,
  };
}

/** The anchor of a new thread on the whole shown screen. */
export function screenAnchor(
  publicationId: string,
  screenPath: string,
  selection: ViewerSelection,
): ThreadAnchor {
  return {
    publicationId,
    screenPath,
    viewport: selection.viewport === "mobile" ? "mobile" : "desktop",
    colorScheme: selection.scheme,
    part: { kind: "screen" },
  };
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
