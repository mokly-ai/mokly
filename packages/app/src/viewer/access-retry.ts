/**
 * When a refused access check of live screens starts again without a press.
 *
 * The session host refuses a check while the link of the sandbox is offline.
 * The link can come back before a read finds it offline, so one online read
 * that comes after the refusal counts as its return. After that, only a read
 * that finds the link offline, or a press, allows another check. A read that
 * came while the refused check ran can be older than the outage: it starts
 * one check too, but does not use up the one of the return.
 */
export class AccessRetry {
  private sandbox: string | undefined;
  private restart: (() => void) | undefined;
  /** Whether the offline link refused the last check, which waits. */
  private waits = false;
  /** Whether an online read came while the last check ran. */
  private readMeanwhile = false;
  private allowed = { early: true, back: true };

  /** A check of the sandbox starts; `restart` starts the next one. */
  started(sandbox: string, restart: () => void) {
    if (sandbox !== this.sandbox) this.allow();
    this.sandbox = sandbox;
    this.restart = restart;
    this.waits = false;
    this.readMeanwhile = false;
  }

  /** No live screens need a check any more. */
  stopped() {
    this.sandbox = undefined;
    this.restart = undefined;
    this.waits = false;
  }

  /** The offline link refused the check that runs. */
  refused() {
    this.waits = true;
    if (this.readMeanwhile) this.start("early");
  }

  /** A read of the sandbox came in, and says whether its link is online. */
  read(sandbox: string, online: boolean) {
    if (sandbox !== this.sandbox) return;
    if (!online) {
      this.allow();
      this.readMeanwhile = false;
    } else if (this.waits) this.start("back");
    else this.readMeanwhile = true;
  }

  /** The reader pressed Try again. */
  pressed() {
    this.allow();
    this.waits = false;
    this.restart?.();
  }

  private allow() {
    this.allowed = { early: true, back: true };
  }

  private start(read: "early" | "back") {
    if (!this.allowed[read]) return;
    this.allowed = { early: false, back: read === "early" };
    this.waits = false;
    this.restart?.();
  }
}
