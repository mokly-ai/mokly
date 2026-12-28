import { useEffect, useState } from "react";

import type { Build } from "../api/types";

import {
  buildElapsed,
  elapsedDuration,
  elapsedText,
  liveElapsed,
} from "./build-elapsed";

/** How often a working build's time moves on, in ms. */
const tickMs = 1_000;

/**
 * The reader's clock, read when the component mounts and again each second
 * until it unmounts.
 */
function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** One elapsed time after its dot, which stay together when the line wraps. */
function Elapsed({ elapsed }: { elapsed: number }) {
  return (
    <span className="fo-build-time">
      <span aria-hidden="true">·</span>
      <time className="fo-build-elapsed" dateTime={elapsedDuration(elapsed)}>
        {elapsedText(elapsed)}
      </time>
    </span>
  );
}

/** A working build's time, which ticks while it is shown. */
function LiveElapsed({ since }: { since: number }) {
  const now = useClock();
  return <Elapsed elapsed={liveElapsed(since, now)} />;
}

/**
 * The end of the build card's reference line: how long the build ran, which
 * counts while it works and stays once it ends. Only a live time mounts the
 * clock, so a build with no time to show or a final time ticks nothing. It
 * is no live region, so a screen reader is not told each second, and a reader
 * who moves to it hears the time it shows.
 */
export function BuildTime({ build }: { build: Build }) {
  const elapsed = buildElapsed(build);
  switch (elapsed.kind) {
    case "none":
      return null;
    case "live":
      return <LiveElapsed since={elapsed.since} />;
    case "final":
      return <Elapsed elapsed={elapsed.elapsed} />;
  }
}
