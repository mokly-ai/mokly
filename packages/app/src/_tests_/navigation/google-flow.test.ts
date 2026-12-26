import assert from "node:assert/strict";
import { test } from "node:test";

import {
  consumeGitHubCallback,
  githubFlowKeys,
  storeGitHubFlow,
} from "../../navigation/github-flow";
import {
  consumeGoogleCallback,
  googleFlowKey,
  storeGoogleFlow,
} from "../../navigation/google-flow";
import { memoryStorage, withWindow } from "../page-window";

const state = "a".repeat(64);
const verifier = "b".repeat(64);
const google = {
  authorizeUrl: "https://accounts.google.test/o/oauth2/v2/auth",
  state,
  codeVerifier: verifier,
};
const github = {
  authorizeUrl: "https://github.test/login/oauth/authorize",
  state: "c".repeat(64),
  codeVerifier: "d".repeat(64),
};

/** Run with a tab whose session storage this test holds. */
function inTab(run: (storage: Storage) => void): void {
  const storage = memoryStorage();
  withWindow({ sessionStorage: storage }, () => run(storage));
}

/** One Google return to a tab that holds the record of `google`. */
function returned(query: string) {
  let attempt: ReturnType<typeof consumeGoogleCallback> | undefined;
  inTab((storage) => {
    assert.equal(storeGoogleFlow(google), true);
    attempt = consumeGoogleCallback(new URLSearchParams(query));
    assert.equal(storage.getItem(googleFlowKey), null, query);
  });
  return attempt;
}

test("a Google return consumes the tab's record, once", () => {
  inTab((storage) => {
    assert.equal(storeGoogleFlow(google), true);
    assert.deepEqual(JSON.parse(storage.getItem(googleFlowKey) ?? "null"), {
      state,
      codeVerifier: verifier,
    });
    const input = new URLSearchParams(`code=provider-code&state=${state}`);
    assert.deepEqual(consumeGoogleCallback(input), {
      status: "valid",
      purpose: "sign-in",
      code: "provider-code",
      state,
      codeVerifier: verifier,
    });
    assert.equal(storage.getItem(googleFlowKey), null);
    // A reload has no input, and a replay of the same input finds no record.
    assert.deepEqual(consumeGoogleCallback(new URLSearchParams()), {
      status: "invalid",
    });
    assert.deepEqual(consumeGoogleCallback(input), { status: "invalid" });
  });
});

test("a missing, duplicate or mismatched state is an invalid flow", () => {
  for (const query of [
    "code=provider-code",
    `code=provider-code&state=`,
    `code=provider-code&state=${state}&state=${state}`,
    `code=provider-code&state=${"e".repeat(64)}`,
    `code=provider-code&state=${state.toUpperCase()}`,
  ]) {
    assert.deepEqual(returned(query), { status: "invalid" }, query);
  }
});

test("a matching provider error, or no code, is Google's refusal", () => {
  for (const query of [
    `error=access_denied&state=${state}`,
    `error=access_denied&code=provider-code&state=${state}`,
    `state=${state}`,
  ]) {
    assert.deepEqual(
      returned(query),
      { status: "refused", purpose: "sign-in" },
      query,
    );
  }
});

test("a duplicate, empty or too long code is an invalid flow", () => {
  for (const query of [
    `code=one&code=two&state=${state}`,
    `code=&state=${state}`,
    `code=${"x".repeat(1025)}&state=${state}`,
  ]) {
    assert.deepEqual(returned(query), { status: "invalid" }, query);
  }
  assert.deepEqual(returned(`code=${"x".repeat(1024)}&state=${state}`), {
    status: "valid",
    purpose: "sign-in",
    code: "x".repeat(1024),
    state,
    codeVerifier: verifier,
  });
});

test("a Google trip and a GitHub trip never read or replace each other's record", () => {
  inTab((storage) => {
    assert.equal(storeGitHubFlow("sign-in", github), true);
    assert.equal(storeGoogleFlow(google), true);
    const githubRecord = storage.getItem(githubFlowKeys["sign-in"]);
    assert.ok(githubRecord);

    // A Google return with GitHub's state does not match GitHub's record, and
    // consuming the Google record leaves GitHub's as it was.
    assert.deepEqual(
      consumeGoogleCallback(
        new URLSearchParams(`code=provider-code&state=${github.state}`),
      ),
      { status: "invalid" },
    );
    assert.equal(storage.getItem(githubFlowKeys["sign-in"]), githubRecord);

    // A new GitHub trip replaces every GitHub record and keeps Google's.
    assert.equal(storeGoogleFlow(google), true);
    const googleRecord = storage.getItem(googleFlowKey);
    assert.equal(storeGitHubFlow("connect", github), true);
    assert.equal(storage.getItem(googleFlowKey), googleRecord);
    assert.deepEqual(
      consumeGitHubCallback(
        new URLSearchParams(`code=provider-code&state=${state}`),
      ),
      { status: "invalid" },
    );
    assert.equal(storage.getItem(googleFlowKey), googleRecord);
  });
});

test("a Google trip keeps nothing it cannot keep whole", () => {
  inTab((storage) => {
    assert.equal(storeGoogleFlow(google), true);
    assert.equal(storeGoogleFlow({ ...google, codeVerifier: "short" }), false);
    assert.equal(storage.getItem(googleFlowKey), null);
  });
  withWindow({ sessionStorage: memoryStorage(true) }, () => {
    assert.equal(storeGoogleFlow(google), false);
    assert.deepEqual(
      consumeGoogleCallback(new URLSearchParams(`code=c&state=${state}`)),
      { status: "invalid" },
    );
  });
  withWindow(undefined, () => {
    assert.equal(storeGoogleFlow(google), false);
  });
});
