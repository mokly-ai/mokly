export type LiveFailure = "failed-open" | "access-lost" | "closed";
export type RecoveryRead = "success" | "retry" | "denied";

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
  private readWait?: {
    sentAtFailure: number;
    seen: boolean;
    recover: boolean;
  };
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

  /** Start one recovery read when the backoff ends and the guard still waits. */
  recoverAccess(
    read: () => Promise<RecoveryRead> | undefined,
    failed: () => void,
    retry: () => void,
  ) {
    const wait = this.readWait;
    if (!wait?.recover || wait.seen || this.backoffPending) return;
    wait.recover = false;
    void read()?.then((result) => {
      if (this.readWait !== wait || wait.seen || result === "success") return;
      if (result === "retry") {
        wait.recover = true;
        this.scheduleRetry(retry);
      }
      failed();
    });
  }

  failed(reason: LiveFailure, sentAtFailure: number, retry: () => void) {
    if (reason === "failed-open") this.failedOpens += 1;
    if (
      reason === "access-lost" ||
      this.failedOpens >= failedOpenLimit ||
      this.readWait
    ) {
      this.readWait = {
        sentAtFailure,
        seen: false,
        recover: reason === "access-lost",
      };
    }
    this.scheduleRetry(retry);
  }

  private scheduleRetry(retry: () => void) {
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
