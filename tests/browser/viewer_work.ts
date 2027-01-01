import type { JSHandle, Page } from "@playwright/test";

/** Page work that `window.holdViewerWork` holds for `awaitViewerWork`. */
export interface HeldViewerWork<Value> {
  readonly work: Promise<Value>;
  readonly held: true;
}

declare global {
  interface Window {
    holdViewerWork<Value>(work: Promise<Value>): HeldViewerWork<Value>;
  }
}

/**
 * Run `pageFunction` in the page, wait until the work that it holds settles,
 * and return the settled value. A rejection of the work rejects the call.
 *
 * Use it for work whose rejection the test expects. For other work, a plain
 * evaluation is enough, because `held_evaluations.ts` holds its promise. Here
 * a handle holds the object, so the page keeps the work until the reply.
 *
 * `window.holdViewerWork` attaches a rejection handler in the same call that
 * starts the work. A rejection before the second call then reaches only the
 * test, not the page's unhandled-rejection report that the error check reads.
 *
 *     await awaitViewerWork(page, () =>
 *       window.holdViewerWork(
 *         (async () => {
 *           await window.evidence.frames.startPick();
 *           window.evidence.update("mobile");
 *         })(),
 *       ),
 *     );
 */
export async function awaitViewerWork<Value, Arg = undefined>(
  page: Page,
  pageFunction: (arg: Arg) => HeldViewerWork<Value>,
  arg?: Arg | JSHandle<Arg>,
): Promise<Value> {
  await page.evaluate(() => {
    window.holdViewerWork ??= (work) => {
      work.catch(() => {});
      return { work, held: true };
    };
  });
  // Playwright passes `arg` through serialization, so its page-side type is
  // `Unboxed<Arg>`. The callers pass plain values, for which the two agree, or
  // a handle, which arrives as the page object that it holds.
  const holder = await page.evaluateHandle(
    pageFunction as (arg: unknown) => HeldViewerWork<Value>,
    arg,
  );
  try {
    // `evaluateHandle` awaits the work itself. `evaluate` would await a new
    // promise that only the protocol references.
    const settled = await holder.evaluateHandle(({ work }) => work);
    try {
      return (await settled.jsonValue()) as Value;
    } finally {
      await settled.dispose();
    }
  } finally {
    await holder.dispose();
  }
}
