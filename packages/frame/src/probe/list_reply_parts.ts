import type { InstanceBoundary } from "../frame_adapter.js";

import {
  encodeMessage,
  type MessageBody,
  type WireLayer,
  type WirePlace,
} from "./schema.js";
import { BYTE_LIMIT, utf8Length } from "./values.js";

type ListReply = Extract<
  MessageBody,
  { type: "boundaries" | "element-boundaries" | "element-layers" }
>;
type Sized<T> = readonly [T, number];

const sized = <T>(item: T): Sized<T> => [
  item,
  utf8Length(JSON.stringify(item)),
];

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

/**
 * Send the entries of one list in parts of at most the message cap, in
 * UTF-8 bytes. Each entry takes one byte for its separator, so a part that
 * holds layers and places counts one byte more than it sends.
 */
function sendParts<T>(
  nonce: string,
  entries: (limit: number) => Iterable<Sized<T>>,
  reply: (entries: readonly T[], more?: true) => MessageBody,
  post: (json: string) => void,
) {
  const empty = utf8Length(encodeMessage(nonce, reply([], true)));
  let part: T[] = [];
  let size = empty;
  for (const [entry, bytes] of entries(BYTE_LIMIT - empty)) {
    if (part.length && size + bytes + 1 > BYTE_LIMIT) {
      post(encodeMessage(nonce, reply(part, true)));
      part = [];
      size = empty;
    }
    size += bytes + Number(part.length > 0);
    part.push(entry);
  }
  post(encodeMessage(nonce, reply(part)));
}

const isLayer = (entry: WireLayer | WirePlace): entry is WireLayer =>
  entry.length > 3;
const isPlace = (entry: WireLayer | WirePlace): entry is WirePlace =>
  entry.length === 3;

export function sendListParts(
  nonce: string,
  body: ListReply,
  post: (json: string) => void,
) {
  const tail = (more?: true) => (more ? { more } : {});
  if (body.type === "boundaries")
    sendParts(
      nonce,
      (limit) => rangeParts(body.boundaries, limit),
      (boundaries, more) => ({ ...body, boundaries, ...tail(more) }),
      post,
    );
  else if (body.type === "element-boundaries")
    sendParts(
      nonce,
      () => body.boundaries.map(sized),
      (boundaries, more) => ({ ...body, boundaries, ...tail(more) }),
      post,
    );
  // The layers come first, so each part holds the next layers, then places.
  else
    sendParts(
      nonce,
      () => [...body.layers, ...body.places].map(sized),
      (entries, more) => ({
        ...body,
        layers: entries.filter(isLayer),
        places: entries.filter(isPlace),
        ...tail(more),
      }),
      post,
    );
}
