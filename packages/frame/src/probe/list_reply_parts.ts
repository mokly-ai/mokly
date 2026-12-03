import type { InstanceBoundary } from "../frame_adapter.js";

import { encodeMessage, type MessageBody } from "./schema.js";
import { BYTE_LIMIT } from "./values.js";

type ListReply = Extract<
  MessageBody,
  { type: "boundaries" | "element-boundaries" }
>;
type Sized<T> = readonly [T, number];

function* rangeParts(
  boundaries: readonly InstanceBoundary[],
  limit: number,
): Generator<Sized<InstanceBoundary>> {
  for (const { key, ranges: original } of boundaries) {
    let ranges: InstanceBoundary["ranges"][number][] = [];
    const empty = JSON.stringify({ key, ranges }).length;
    let size = empty;
    for (const range of original) {
      const bytes = JSON.stringify(range).length;
      if (ranges.length && size + bytes + 1 > limit) {
        yield [{ key, ranges }, size];
        ranges = [];
        size = empty;
      }
      size += bytes + Number(ranges.length > 0);
      ranges.push(range);
    }
    yield [{ key, ranges }, size];
  }
}

function sendParts<T>(
  nonce: string,
  entries: (limit: number) => Iterable<Sized<T>>,
  reply: (boundaries: readonly T[], more?: true) => MessageBody,
  post: (json: string) => void,
) {
  const empty = encodeMessage(nonce, reply([], true)).length;
  let boundaries: T[] = [];
  let size = empty;
  for (const [boundary, bytes] of entries(BYTE_LIMIT - empty)) {
    if (boundaries.length && size + bytes + 1 > BYTE_LIMIT) {
      post(encodeMessage(nonce, reply(boundaries, true)));
      boundaries = [];
      size = empty;
    }
    size += bytes + Number(boundaries.length > 0);
    boundaries.push(boundary);
  }
  post(encodeMessage(nonce, reply(boundaries)));
}

export function sendListParts(
  nonce: string,
  body: ListReply,
  post: (json: string) => void,
) {
  if (body.type === "boundaries")
    sendParts(
      nonce,
      (limit) => rangeParts(body.boundaries, limit),
      (boundaries, more) => ({
        ...body,
        boundaries,
        ...(more ? { more } : {}),
      }),
      post,
    );
  else
    sendParts(
      nonce,
      () =>
        body.boundaries.map(
          (boundary) => [boundary, JSON.stringify(boundary).length] as const,
        ),
      (boundaries, more) => ({
        ...body,
        boundaries,
        ...(more ? { more } : {}),
      }),
      post,
    );
}
