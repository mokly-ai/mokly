import { FrameError } from "@mokly/frame/internal";

/** Internal cancellation is distinct from a current adapter reporting disposal. */
export class ObsoleteInspection extends FrameError {
  constructor() {
    super("disposed");
  }
}

/**
 * Wait for `action` until one of `signals` aborts, and then reject at once
 * with `ObsoleteInspection`, also when the action settles late or never.
 */
export async function untilObsolete<T>(
  signals: readonly AbortSignal[],
  action: () => Promise<T>,
): Promise<T> {
  const check = () => {
    if (signals.some(({ aborted }) => aborted)) throw new ObsoleteInspection();
  };
  check();
  let abort = () => {};
  const obsolete = new Promise<never>((_resolve, reject) => {
    abort = () => reject(new ObsoleteInspection());
  });
  // An action that ends its own wait and throws at once leaves no other handler.
  obsolete.catch(() => undefined);
  for (const signal of signals)
    signal.addEventListener("abort", abort, { once: true });
  try {
    const result = await Promise.race([action(), obsolete]);
    check();
    return result;
  } catch (error) {
    check();
    throw error;
  } finally {
    for (const signal of signals) signal.removeEventListener("abort", abort);
  }
}

/** A request fences both effects and caller completion, even for custom adapters. */
export class InspectionWork {
  /** `ended` can give the error of the end instead of `ObsoleteInspection`. */
  constructor(
    readonly signal: AbortSignal,
    private available: () => boolean,
    private ended?: () => Error | undefined,
  ) {}
  current = (): boolean => !this.signal.aborted && this.available();
  check(): void {
    if (!this.current()) throw this.ended?.() ?? new ObsoleteInspection();
  }
  async run<T>(
    action: () => Promise<T>,
    fail?: (error: unknown) => Error,
  ): Promise<T> {
    this.check();
    try {
      const result = await untilObsolete([this.signal], action);
      this.check();
      return result;
    } catch (error) {
      this.check();
      throw error instanceof ObsoleteInspection || !fail ? error : fail(error);
    }
  }
}
