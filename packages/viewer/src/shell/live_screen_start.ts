/**
 * The start of a frame's live screen, under the
 * [start rule](../../../../docs/protocol/mokly-live-screens.md#the-start):
 * the frame starts when its session is ready and the canvas shows it, once
 * for each mount. A component frame takes the size of its live content once,
 * after `ready`. A start that the frame refuses, a `failed` outcome, and an
 * adapter without `startLive` record the failure, so the frame opens its
 * static document, under `live_screen_frame.ts`.
 */

import { useEffect, useRef, useState } from "react";

import type { FrameEvent, MountedFrame } from "@mokly/frame";

import type { FrameReadyListener } from "./frame_mount_types.js";
import type { LiveScreenFrame, ShellLiveScreens } from "./live_screens.js";

/** The ready session of a live document. */
interface LiveSession {
  mounted: MountedFrame;
  screen: LiveScreenFrame;
  signal: AbortSignal;
}

/** What starts a frame's live screen. */
export interface LiveScreenStartInput {
  /** The live document of the frame's element, if it runs live. */
  screen: LiveScreenFrame | undefined;
  /** Whether the canvas shows the frame. */
  shown: boolean;
  /** Hears of each ready session, and again of a live one after `ready`. */
  onReady: FrameReadyListener | undefined;
  screens: ShellLiveScreens | undefined;
}

/**
 * Start the frame's live screen. The returned listeners go to the frame's
 * mount: `onReady` hears each ready session, and `onEvent` its events.
 */
export function useLiveScreenStart(input: LiveScreenStartInput): {
  onEvent: (event: FrameEvent) => void;
  onReady: FrameReadyListener;
} {
  const [session, setSession] = useState<LiveSession>();
  const latest = useRef(input);
  latest.current = input;
  const current = useRef(session);
  current.current = session;
  const started = useRef(new WeakSet<MountedFrame>());
  const fail = (live: LiveSession) => {
    if (!live.signal.aborted)
      latest.current.screens?.fail(live.screen.frame, live.screen.documentKey);
  };
  const { shown } = input;
  useEffect(() => {
    if (!session || !shown || session.signal.aborted) return;
    if (started.current.has(session.mounted)) return;
    started.current.add(session.mounted);
    if (!session.mounted.startLive) {
      fail(session);
      return;
    }
    session.mounted.startLive().catch(() => fail(session));
  }, [session, shown]);
  return {
    onEvent(event) {
      const live = current.current;
      if (event.type !== "live" || !live || live.signal.aborted) return;
      if (event.state === "failed") fail(live);
      else latest.current.onReady?.(live.mounted, live.signal);
    },
    onReady(mounted, signal) {
      latest.current.onReady?.(mounted, signal);
      const screen = latest.current.screen;
      if (screen) setSession({ mounted, screen, signal });
    },
  };
}
