export type LiveFailure = "failed-open" | "access-lost" | "closed";

const firstRetryMs = 500;
const maxRetryMs = 15_000;
const failedOpenLimit = 5;

/**
 * When a project socket may open again. A refused upgrade hides its status, so
 * after a 4403 close or a run of failed opens each open also waits for a
 * successful REST read of the project sent after the last failure.
 */
export class LiveReconnect {
  private retryDelay = firstRetryMs;
  private failedOpens = 0;
  private readWait?: { sentAtFailure: number; seen: boolean };
  private cancelRetry?: () => void;

  constructor(
    private readonly schedule: (delayMs: number, run: () => void) => () => void,
    private readonly random: () => number,
  ) {}

  get ready(): boolean {
    return !this.cancelRetry && (!this.readWait || this.readWait.seen);
  }

  acceptRead(requestNumber: number): boolean {
    const wait = this.readWait;
    if (!wait || wait.seen || requestNumber <= wait.sentAtFailure) return false;
    wait.seen = true;
    return true;
  }

  failed(
    reason: LiveFailure,
    sentAtFailure: number,
    canConnect: boolean,
    retry: () => void,
  ) {
    if (reason === "failed-open") this.failedOpens += 1;
    if (
      reason === "access-lost" ||
      this.failedOpens >= failedOpenLimit ||
      this.readWait
    ) {
      this.readWait = { sentAtFailure, seen: false };
    }
    if (!canConnect && !this.readWait) return;

    const delay = this.retryDelay;
    const jitter = Math.floor(delay * this.random() * 0.2);
    this.retryDelay = Math.min(delay * 2, maxRetryMs);
    this.cancelRetry = this.schedule(delay - jitter, () => {
      this.cancelRetry = undefined;
      retry();
    });
  }

  opened() {
    this.retryDelay = firstRetryMs;
    this.failedOpens = 0;
    this.readWait = undefined;
  }

  pause() {
    // Keep the timer in a read wait so showing the tab cannot bypass it.
    if (!this.readWait) this.cancel();
  }

  cancel() {
    this.cancelRetry?.();
    this.cancelRetry = undefined;
  }
}
