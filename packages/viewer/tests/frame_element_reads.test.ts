import assert from "node:assert/strict";
import { test } from "node:test";

import { FrameError } from "@mokly/frame/internal";

import { FrameElementReads } from "../src/shell/frame_element_reads.js";

import { addFrame, elementRegistry } from "./frame_elements_fixture.js";

/**
 * The reader over one frame. `answer` rejects a list of the frame, or lets it
 * measure, and `read` gives the lists that one read sent, and its elements.
 */
function reader(answer: (elements: readonly number[]) => void) {
  const { session } = addFrame(elementRegistry().registry);
  const reads = new FrameElementReads();
  const read = async (elements: Iterable<number>, held = () => true) => {
    const lists: (readonly number[])[] = [];
    const result = reads
      .read({
        session,
        wanted: () => new Set(elements),
        held,
        list: async (requested) => {
          lists.push(requested);
          answer(requested);
          return requested.map((element) => ({ element, boxes: [] }));
        },
      })
      .then(
        (measured) =>
          measured?.map((read) =>
            "error" in read ? { failed: read.element } : read.element,
          ),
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

test("an element that was over the limit is measured with the others again after it fits, or at a new usage revision", async () => {
  let long = true;
  const { read, session } = reader((elements) =>
    limited(long && elements.includes(2)),
  );
  await read([1, 2]);
  assert.deepEqual((await read([1, 2])).lists, [[1], [2]]);
  session.usageRevision++;
  long = false;
  assert.deepEqual((await read([1, 2])).lists, [[1, 2]]);

  long = true;
  await read([1, 2]);
  long = false;
  assert.deepEqual((await read([1, 2])).lists, [[1], [2]]);
  assert.deepEqual((await read([1, 2])).lists, [[1, 2]]);
});

test("a list with too many boxes in total is split and fails no element", async () => {
  // 130 elements of 64 boxes pass the 8,192 boxes of one list.
  const { read } = reader(({ length }) => limited(length * 64 > 8192));
  const elements = Array.from({ length: 130 }, (_, index) => index + 1);
  const { lists, result } = await read(elements);
  assert.deepEqual(
    lists.map(({ length }) => length),
    [130, 65, 65],
  );
  assert.deepEqual(result, elements);
});

test("a split leaves out an element that no consumer needs any more", async () => {
  const wanted = new Set([1, 2, 3, 4]);
  const { read } = reader((elements) => {
    if (elements.length === 4)
      for (const gone of [1, 2, 4]) wanted.delete(gone);
    limited(elements.includes(4));
  });
  assert.deepEqual((await read(wanted)).lists, [[1, 2, 3, 4], [3]]);
});

test("a split that no consumer needs after its last list sends no empty list", async () => {
  let held = true;
  const { read } = reader((elements) => {
    if (elements.length === 1) held = false;
    limited(true);
  });
  assert.deepEqual((await read([1, 2], () => held)).lists, [[1, 2], [1]]);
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

for (const code of ["limit", "missing-instance"] as const)
  test(`a late ${code} for an element that no consumer needs any more leaves the other elements to measure`, async () => {
    const wanted = new Set([1, 2]);
    const { read } = reader((elements) => {
      if (elements.length === 2) throw new FrameError("limit");
      if (!elements.includes(1)) return;
      wanted.delete(1);
      throw new FrameError(code);
    });
    assert.deepEqual(await read(wanted), {
      result: [2],
      lists: [[1, 2], [1], [2]],
    });
  });

test("a late answer to a read that no consumer needs any more changes no later read", async () => {
  let held = true;
  let long = true;
  const { read } = reader((elements) => {
    // The answer to the empty list, or to the element alone, comes late.
    if (elements.length === 0 || (!long && elements[0] === 2)) held = false;
    limited(long && elements.includes(2));
  });
  await read([1, 2], () => held);
  held = true;
  assert.deepEqual((await read([1, 2])).lists[0], [1, 2]);

  held = true;
  long = false;
  await read([1, 2], () => held);
  long = true;
  assert.deepEqual((await read([1, 2])).lists, [[1], [2]]);
});
