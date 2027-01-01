/** Every evaluation of a browser spec, with its promise held in the page. */

import { fileURLToPath } from "node:url";

import type { Browser } from "@playwright/test";

type Method = (this: unknown, ...args: unknown[]) => Promise<unknown>;
type Evaluator = Record<
  "evaluate" | "evaluateHandle" | "$eval" | "$$eval",
  Method
>;

const held = 'globalThis[Symbol.for("mokly.held-evaluations")]';
let evaluations = 0;

/**
 * Hold the promise of each evaluation that a page, a frame, a locator, or a
 * handle of this worker starts, until the test has its result.
 *
 * Chromium's protocol holds the promise of an evaluation only weakly. When
 * the promise settles in a later task, nothing else may reference it until
 * the protocol reply, one microtask later and behind the microtasks of the
 * page. A garbage collection in that gap loses the reply ("Promise was
 * collected"), and Playwright reports "Execution context was destroyed, most
 * likely because of a navigation", although no page navigated.
 *
 * The client classes are not exported, so this takes them from a live page.
 * `Page` and `Locator` evaluate through the methods of `Frame` and the
 * handles. A value that is no promise still takes one protocol call. The load
 * that `addScriptTag` and `addStyleTag` await is inside Playwright, so nothing
 * here holds it.
 */
export async function holdEvaluations(browser: Browser): Promise<void> {
  const page = await browser.newPage();
  const root = await page.evaluateHandle(() => document.documentElement);
  const element = Object.getPrototypeOf(root) as Evaluator;
  hideOwnFrames();
  holdMethods(Object.getPrototypeOf(page.mainFrame()) as Evaluator);
  holdMethods(element);
  holdMethods(Object.getPrototypeOf(element) as Evaluator);
  await page.close();
}

function holdMethods(owner: Evaluator): void {
  const { evaluate, evaluateHandle } = owner;
  for (const name of ["evaluate", "$eval", "$$eval"] as const) {
    if (!Object.hasOwn(owner, name)) continue;
    const method = owner[name];
    const position = name === "evaluate" ? 0 : 1;
    owner[name] = async function (...args) {
      const id = `held evaluation ${(evaluations += 1)}`;
      args[position] = holdingValue(args[position], id);
      const result = await method.apply(this, args);
      if (result !== id) return result;
      // `evaluateHandle` awaits the held promise itself. `evaluate` would
      // await a new promise that only the protocol references.
      await evaluateHandle.call(this, settledWork, id);
      return evaluate.call(this, takeOutcome, id);
    };
  }
  if (Object.hasOwn(owner, "evaluateHandle"))
    owner.evaluateHandle = async function (pageFunction, ...rest) {
      return evaluateHandle.call(this, holdingResult(pageFunction), ...rest);
    };
}

/** Return `id` in place of a promise, and keep the promise and its outcome. */
function holdingValue(pageFunction: unknown, id: string): unknown {
  return withSource(
    pageFunction,
    (source) => `(...args) => { const result = (${source})(...args);
      if (typeof result !== "object" || typeof result?.then !== "function")
        return result;
      const work = {};
      work.settled = Promise.resolve(result).then(
        (value) => { work.take = () => value; },
        (error) => { work.take = () => { throw error; }; },
      );
      (${held} ??= {})["${id}"] = work;
      return "${id}";
    }`,
  );
}

/** Keep a returned promise, which the protocol awaits itself, with the page. */
function holdingResult(pageFunction: unknown): unknown {
  return withSource(
    pageFunction,
    (source) => `(...args) => { const result = (${source})(...args);
      if (typeof result === "object" && typeof result?.then === "function")
        (${held} ??= {})["held evaluation ${(evaluations += 1)}"] = result;
      return result;
    }`,
  );
}

/** A navigation during the work replaces the page that held it. */
const heldWork = `
  const id = args.at(-1);
  const work = ${held}?.[id];
  if (!work)
    throw new Error("Execution context was destroyed, most likely because of a navigation.");`;
const settledWork = withSource(
  () => undefined,
  () => `(...args) => {${heldWork}
    return work.settled;
  }`,
);
const takeOutcome = withSource(
  () => undefined,
  () => `(...args) => {${heldWork}
    delete ${held}[id];
    return work.take();
  }`,
);

/** Playwright sends the text of a page function to the page. */
function withSource(
  pageFunction: unknown,
  change: (source: string) => string,
): unknown {
  if (typeof pageFunction !== "function") return pageFunction;
  const source = change(String(pageFunction));
  return Object.assign(() => undefined, { toString: () => source });
}

/**
 * Leave the frames of this file out of each stack. Playwright names a call
 * and finds its line from the stack, so errors and traces keep the method and
 * the line of the spec.
 */
function hideOwnFrames(): void {
  const prepare = Error.prepareStackTrace;
  if (!prepare) return;
  const own = [import.meta.url, fileURLToPath(import.meta.url)];
  Error.prepareStackTrace = (error, sites) =>
    prepare(
      error,
      sites.filter((site) => !own.includes(site.getFileName() ?? "")),
    );
}
