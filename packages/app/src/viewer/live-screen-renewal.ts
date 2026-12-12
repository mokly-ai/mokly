import { shareRenewal } from "./source-store";

const interval = 4 * 60_000;
const firstRetry = 1_000;
const maxRetry = 60_000;

function visible() {
  return document.visibilityState === "visible";
}

function waitForVisibility(signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController();
    signal.addEventListener(
      "abort",
      () => {
        listeners.abort();
        reject(signal.reason);
      },
      { signal: listeners.signal },
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!visible()) return;
        listeners.abort();
        resolve();
      },
      { signal: listeners.signal },
    );
  });
}

/** The confirmed visit shares renewal and its next deadline across all live reads. */
export function createScreenRenewal(
  exchangedAt: number,
  exchange: () => Promise<void>,
  signal: AbortSignal,
) {
  let due = exchangedAt + interval;
  let retry = firstRetry;
  let schedule: (() => void) | undefined;
  const renew = shareRenewal(async () => {
    signal.throwIfAborted();
    while (!visible()) {
      await waitForVisibility(signal);
      signal.throwIfAborted();
    }
    try {
      await exchange();
      due = Date.now() + interval;
      retry = firstRetry;
    } catch (error) {
      due = Date.now() + retry;
      retry = Math.min(retry * 2, maxRetry);
      throw error;
    } finally {
      schedule?.();
    }
  });

  function watchScreenRenewal(): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function wake() {
      clearTimeout(timer);
      if (signal.aborted || !visible()) return;
      const remaining = due - Date.now();
      if (remaining > 0) timer = setTimeout(wake, remaining);
      else void renew().catch(() => undefined);
    }
    schedule = wake;
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      schedule = undefined;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }

  return { renew, watchScreenRenewal };
}
