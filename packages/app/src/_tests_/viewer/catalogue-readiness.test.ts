import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import type { AccessState } from "../../viewer/access";
import { catalogueReadiness } from "../../viewer/catalogue-readiness";
import type { ReadinessCatalogue } from "../../viewer/catalogue-readiness";

/**
 * The one rule of a ready publication's catalogue state, which the stage
 * draws and the command palette's Screens tab follows. Each access state and
 * each index read gives one kind.
 */

/** The refusal of the access exchange: Mokly was busy. */
const refusal = new ApiError({
  code: "unavailable",
  reason: "unavailable",
  message: "The API is busy.",
  requestId: "req_catalogue_readiness",
  status: 503,
});

/** An index read in `status`, with a version failure when `failed` says. */
function read(
  status: ReadinessCatalogue["read"]["status"],
  failed = false,
): ReadinessCatalogue {
  return failed
    ? { read: { status }, failure: { details: "index v99" } }
    : { read: { status } };
}

test("the access exchange decides before the index read", () => {
  const loaded = read("ready");
  const cases: [AccessState, string][] = [
    [{ status: "granting" }, "opening"],
    [{ status: "refused", error: refusal }, "refused"],
    [{ status: "blocked" }, "blocked"],
    [{ status: "granted" }, "ready"],
    [{ status: "open" }, "ready"],
  ];
  for (const [access, kind] of cases)
    assert.equal(catalogueReadiness(access, loaded).kind, kind, access.status);
  assert.deepEqual(
    catalogueReadiness({ status: "refused", error: refusal }, loaded),
    { kind: "refused", error: refusal },
  );
});

test("with access, a version failure comes first, then the index read's state", () => {
  const open: AccessState = { status: "open" };
  assert.deepEqual(catalogueReadiness(open, read("ready", true)), {
    kind: "version",
    failure: { details: "index v99" },
  });
  assert.equal(catalogueReadiness(open, read("failed", true)).kind, "version");
  assert.equal(catalogueReadiness(open, read("failed")).kind, "failed");
  assert.equal(catalogueReadiness(open, read("loading")).kind, "opening");
  assert.equal(catalogueReadiness(open, read("idle")).kind, "opening");
});
