/** A host whose `onPickEnd` throws, and the errors that then reach its page. */

import type { TestContext } from "node:test";

import type { PickEnd } from "../src/host/types.js";

/**
 * Throw from the `onPickEnd` of a fixture that records each pick event with
 * `picks.push`. The event stays in the record. Gives the thrown value.
 */
export function throwAtPickEnd(picks: ("start" | PickEnd)[]): Error {
  const value = new Error("The host failed.");
  const record = picks.push.bind(picks);
  picks.push = (...events) => {
    const length = record(...events);
    if (events.some((event) => event !== "start")) throw value;
    return length;
  };
  return value;
}

/**
 * Record each value that the page's `error` and `unhandledrejection` events
 * give the host, from this call on. The DOM must be registered.
 */
export function uncaughtValues(t: TestContext): unknown[] {
  const values: unknown[] = [];
  window.addEventListener("error", (event) => {
    values.push(event.error);
    event.preventDefault();
  });
  const reject = (error: unknown) => values.push(error);
  process.on("unhandledRejection", reject);
  t.after(() => process.off("unhandledRejection", reject));
  return values;
}
