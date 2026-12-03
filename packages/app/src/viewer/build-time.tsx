import { useEffect, useState } from "react";

import type { Build } from "../api/types";

import { buildElapsed, elapsedDuration, elapsedText } from "./build-elapsed";
import { buildActive } from "./build-state";

/** How often a working build's time moves on, in ms. */
const tickMs = 1_000;

/**
 * The reader's clock, read again each second while `ticking` is true. Nothing
 * ticks once the build ends or the card unmounts.
 */
function useClock(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(timer);
  }, [ticking]);
  return now;
}

/**
 * The end of the build card's reference line: how long the build ran, which
 * counts while it works and stays once it ends. It is no live region, so a
 * screen reader is not told each second, and a reader who moves to it hears
 * the time it shows.
 */
export function BuildTime({ build }: { build: Build }) {
  const now = useClock(buildActive(build.state));
  const elapsed = buildElapsed(build, now);
  if (elapsed === undefined) return null;
  return (
    <>
      <span aria-hidden="true">·</span>
      <time className="fo-build-elapsed" dateTime={elapsedDuration(elapsed)}>
        {elapsedText(elapsed)}
      </time>
    </>
  );
}
