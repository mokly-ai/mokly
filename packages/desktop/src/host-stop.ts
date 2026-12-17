export type Schedule = (callback: () => void, delay: number) => () => void;
export type HostSignal = "SIGTERM" | "SIGKILL";
export type SignalGroup = (pid: number, signal: HostSignal) => void;

const stopDelays = {
  idle: [10_000, 20_000],
  quit: [2_000, 4_000],
} as const;

export type StopMode = keyof typeof stopDelays;

/** Set both deadlines from the stop request. Cancel them when the streams close. */
export function scheduleHostStop(
  mode: StopMode,
  schedule: Schedule,
  send: (signal: HostSignal) => void,
): () => void {
  const [termDelay, killDelay] = stopDelays[mode];
  const cancelTerm = schedule(() => send("SIGTERM"), termDelay);
  const cancelKill = schedule(() => send("SIGKILL"), killDelay);
  return () => {
    cancelTerm();
    cancelKill();
  };
}

export function signalHostGroup(pid: number, signal: HostSignal): void {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    // The group can end before Node delivers the close event.
    if (!(error instanceof Error && "code" in error && error.code === "ESRCH"))
      throw error;
  }
}
