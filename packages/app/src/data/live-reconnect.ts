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
  private retryDelay?: number;
  private failedOpens = 0;
  private readWait?: { sentAtFailure: number; seen: boolean };
  private backoffPending = false;

  constructor(
    private readonly schedule: (delayMs: number, run: () => void) => void,
    private readonly random: () => number,
  ) {}

  get recovering(): boolean {
    return this.retryDelay !== undefined;
  }

  get ready(): boolean {
    return !this.backoffPending && (!this.readWait || this.readWait.seen);
  }

  acceptRead(requestNumber: number): boolean {
    const wait = this.readWait;
    if (!wait || wait.seen || requestNumber <= wait.sentAtFailure) return false;
    wait.seen = true;
    return true;
  }

  failed(reason: LiveFailure, sentAtFailure: number, retry: () => void) {
    if (reason === "failed-open") this.failedOpens += 1;
    if (
      reason === "access-lost" ||
      this.failedOpens >= failedOpenLimit ||
      this.readWait
    ) {
      this.readWait = { sentAtFailure, seen: false };
    }
    const delay = this.retryDelay ?? firstRetryMs;
    const jitter = Math.floor(delay * this.random() * 0.2);
    this.retryDelay = Math.min(delay * 2, maxRetryMs);
    this.backoffPending = true;
    this.schedule(delay - jitter, () => {
      this.backoffPending = false;
      retry();
    });
  }

  opened() {
    this.retryDelay = undefined;
    this.failedOpens = 0;
    this.readWait = undefined;
  }
}
