import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
// Importing the server render points Expo Router at the press doubles, so the
// landing's module loads in Node.
import "../../server-render";

/*
 * The GitHub landing of a sign-in that would make a new account while the
 * operator closes new accounts: the API refuses the exchange with
 * `sign-ups-closed`, and the landing says so, with Back to sign in as the one
 * way on. The email landing's row is in `callback-screen.test.ts`.
 */

const closed = new ApiError({
  code: "failed-precondition",
  reason: "sign-ups-closed",
  message: "New accounts are closed for now.",
  requestId: "01994f10-0000-7000-8000-0000000000dd",
  status: 400,
});

test("a GitHub sign-in that the API refuses as sign-ups-closed says that new accounts are closed, with Back to sign in", async () => {
  const { refused } =
    await import("../../../screens/account/github-callback-screen");
  assert.deepEqual(
    refused(
      {
        status: "valid",
        purpose: "sign-in",
        code: "code",
        state: "a".repeat(64),
        codeVerifier: "b".repeat(64),
      },
      closed,
    ),
    {
      title: "New accounts are closed for now",
      action: "Back to sign in",
      href: "/sign-in",
    },
  );
});
