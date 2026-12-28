import assert from "node:assert/strict";
import { test } from "node:test";

import { FrameError } from "@mokly/frame/internal";

import { FrameElementReads } from "../src/shell/frame_element_reads.js";

import { addFrame, elementRegistry } from "./frame_elements_fixture.js";

/**
 * The reader over one frame. `answer` rejects a list of the frame, or lets it
 * measure, and `read` gives the length of each list that one read sent.
 */
function reader(answer: (elements: readonly number[]) => void) {
  const { session } = addFrame(elementRegistry().registry);
  const reads = new FrameElementReads();
  const read = async (elements: readonly number[], held = () => true) => {
    const lists: (readonly number[])[] = [];
    const result = reads
      .read({
        session,
        elements,
        held,
        list: async (requested) => {
          lists.push(requested);
          answer(requested);
          return requested.map((element) => ({ element, boxes: [] }));
        },
      })
      .then(
        (measured) => measured?.map(({ element }) => element),
        (error: unknown) => (error as FrameError).code,
      );
    return { result: await result, lists };
  };
  return { read, session };
}

const limited = (condition: boolean) => {
  if (condition) throw new FrameError("limit");
};

test("a frame that takes no more requests fails the whole read and leaves the next read in one list", async () => {
  let full = true;
  const { read } = reader(() => limited(full));
  assert.equal((await read([1, 2, 3, 4])).result, "limit");
  full = false;
  assert.deepEqual(await read([1, 2, 3, 4]), {
    result: [1, 2, 3, 4],
    lists: [[1, 2, 3, 4]],
  });
});

test("a new usage revision measures an element that was over the limit with the others again", async () => {
  let long = true;
  const { read, session } = reader((elements) =>
    limited(long && elements.includes(2)),
  );
  await read([1, 2]);
  long = false;
  assert.deepEqual((await read([1, 2])).lists, [[1], [2]]);
  session.usageRevision++;
  assert.deepEqual((await read([1, 2])).lists, [[1, 2]]);
});

test("a read of more elements than one list can name sends full lists of 1,024", async () => {
  const { read } = reader(({ length }) => limited(length > 1024));
  const elements = Array.from({ length: 1030 }, (_, index) => index + 1);
  const { lists, result } = await read(elements);
  assert.deepEqual(result, elements);
  assert.deepEqual(
    lists.map(({ length }) => length),
    [1024, 6],
  );
});

test("a split ends after the request that runs when no consumer needs the answer any more", async () => {
  let held = true;
  const { read } = reader((elements) => {
    if (elements.length === 2) held = false;
    limited(elements.includes(4));
  });
  assert.deepEqual(await read([1, 2, 3, 4], () => held), {
    result: undefined,
    lists: [
      [1, 2, 3, 4],
      [1, 2],
    ],
  });
});

test("an error other than the limit fails the whole read without a split", async () => {
  const { read } = reader(() => {
    throw new FrameError("invalid-boundary");
  });
  assert.deepEqual(await read([1, 2]), {
    result: "invalid-boundary",
    lists: [[1, 2]],
  });
});
