import assert from "node:assert/strict";
import { test } from "node:test";

import { startedQuery } from "../../viewer/selection";

import { removed } from "./fixtures";

test("a start carries the viewer's keys to the new branch's address and leaves the rest behind", () => {
  assert.equal(
    startedQuery(
      "?branch=main&view=changes&catalogueScreen=notice%2Fdraft" +
        `&catalogueSnapshot=${removed.snapshotId}&viewport=mobile` +
        "&scheme=dark&search=notice&tag=a&tag=b&panel=history" +
        "&settings=account&from=review&screen=reserved",
    ),
    "view=changes&catalogueScreen=notice%2Fdraft&viewport=mobile" +
      "&scheme=dark&search=notice&tag=a&tag=b",
  );
  assert.equal(startedQuery("?branch=main"), "");
});
