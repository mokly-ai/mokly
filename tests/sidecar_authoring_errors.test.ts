import assert from "node:assert/strict";
import test from "node:test";

import {
  failOnAuthoringErrors,
  withAuthoringErrors,
} from "../packages/mokly/src/authoring/errors.js";

/** One of Mokly's own errors, which the author's code catches. */
function caught(message: string): void {
  try {
    withAuthoringErrors(() => {
      throw new Error(message);
    });
  } catch {
    // The author's code goes on.
  }
}

test("a render inside a render keeps its errors apart from the outer render", () => {
  assert.throws(
    () =>
      failOnAuthoringErrors(() => {
        assert.throws(() => failOnAuthoringErrors(() => caught("Inner")), {
          message: "Inner",
        });
        caught("Outer");
      }),
    { message: "Outer" },
  );
  assert.equal(
    failOnAuthoringErrors(() => {
      assert.throws(() => failOnAuthoringErrors(() => caught("Inner")));
      return "Healthy";
    }),
    "Healthy",
  );
});

test("a render inside a render that throws keeps the record of the outer render", () => {
  assert.throws(
    () =>
      failOnAuthoringErrors(() => {
        assert.throws(
          () =>
            failOnAuthoringErrors(() => {
              throw new Error("Product error");
            }),
          { message: "Product error" },
        );
        caught("Outer");
      }),
    { message: "Outer" },
  );
});
