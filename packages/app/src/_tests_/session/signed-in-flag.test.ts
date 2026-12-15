/**
 * The signed-in key that the site home reads, as
 * docs/protocol/cloud/marketing-site.md#signed-in-readers fixes it: the app
 * keeps it in step with the session state.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { transportError } from "../../api/errors";
import type { SessionState } from "../../session/context";
import {
  SIGNED_IN_KEY,
  SIGNED_IN_VALUE,
  recordSessionState,
} from "../../session/signed-in-flag";
import { memoryStorage, withWindow } from "../page-window";

import { session } from "./fixture";

const signedIn: SessionState = {
  status: "signed-in",
  session: session(false),
};
const signedOut: SessionState = { status: "signed-out" };
const failed: SessionState = {
  status: "error",
  error: transportError("request-id"),
};

/** The key's value after each state in turn, starting from `held`. */
function keyAfter(
  states: readonly SessionState[],
  held?: string,
): string | null {
  const localStorage = memoryStorage();
  if (held !== undefined) localStorage.setItem(SIGNED_IN_KEY, held);
  withWindow({ localStorage }, () => {
    for (const state of states) recordSessionState(state);
  });
  return localStorage.getItem(SIGNED_IN_KEY);
}

test("signed in writes the key, and signed out removes it", () => {
  assert.equal(keyAfter([signedIn]), SIGNED_IN_VALUE);
  assert.equal(keyAfter([signedIn, signedOut]), null);
  assert.equal(keyAfter([signedOut], SIGNED_IN_VALUE), null);
});

test("a loading or failed read keeps the key as it is", () => {
  for (const state of [{ status: "loading" } as const, failed]) {
    assert.equal(keyAfter([state], SIGNED_IN_VALUE), SIGNED_IN_VALUE);
    assert.equal(keyAfter([state]), null);
  }
});

test("storage that throws, no storage, or no window, changes nothing and throws nothing", () => {
  for (const page of [{ localStorage: memoryStorage(true) }, {}, undefined]) {
    withWindow(page, () => {
      recordSessionState(signedIn);
      recordSessionState(signedOut);
    });
  }
});
