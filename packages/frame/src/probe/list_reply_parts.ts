import type { InstanceBoundary } from "../frame_adapter.js";

import {
  encodeMessage,
  type MessageBody,
  type WireLayer,
  type WirePlace,
  type WireVersion,
} from "./schema.js";
import { BYTE_LIMIT, utf8Length } from "./values.js";

type ListReply = Extract<
  MessageBody,
  { type: "boundaries" | "element-boundaries" | "element-layers" }
>;
type Range = InstanceBoundary["ranges"][number];
/**
 * An entry of a list, its size in UTF-8 bytes of JSON, and its array: a layer
 * list holds its layers in array 0 and its places in array 1.
 */
type Sized<T> = readonly [entry: T, bytes: number, array: number];

/** One list reply: its sized entries, and the reply that sends some. */
interface List<T> {
  /** The entries in order, none of more than `room` bytes. */
  entries(room: number): Iterable<Sized<T>>;
  reply(entries: readonly T[], more?: true): MessageBody;
}

const sized = <T>(entry: T, array = 0): Sized<T> => [
  entry,
  utf8Length(JSON.stringify(entry)),
  array,
];

/**
 * The instance boundaries in chunks of whole ranges, each of at most `room`
 * bytes: a boundary that passes it continues in the next chunk.
 */
function* rangeChunks(
  boundaries: readonly (readonly [string, readonly Sized<Range>[]])[],
  room: number,
): Generator<Sized<InstanceBoundary>> {
  for (const [key, sizedRanges] of boundaries) {
    let ranges: Range[] = [];
    const empty = JSON.stringify({ key, ranges }).length;
    let size = empty;
    for (const [range, bytes] of sizedRanges) {
      if (ranges.length && size + bytes + 1 > room) {
        yield [{ key, ranges }, size, 0];
        ranges = [];
        size = empty;
      }
      size += bytes + Number(ranges.length > 0);
      ranges.push(range);
    }
    yield [{ key, ranges }, size, 0];
  }
}

/**
 * Send a list in one message when its reply fits the message cap without
 * `more`, else in parts of at most the cap, each but the last with `more`.
 * The sizes of the entries give the size of each message, so the whole list
 * is never encoded. A separator joins two entries of one array.
 */
function sendEntries<T>(
  nonce: string,
  body: ListReply,
  version: WireVersion,
  post: (json: string) => void,
  { entries, reply }: List<T>,
): void {
  const head = (more?: true) =>
    utf8Length(encodeMessage(nonce, reply([], more), version));
  let size = head();
  let array: number | undefined;
  for (const [, bytes, next] of entries(Infinity)) {
    size += bytes + Number(array === next);
    array = next;
  }
  if (size <= BYTE_LIMIT) return post(encodeMessage(nonce, body, version));
  const empty = head(true);
  let part: T[] = [];
  size = empty;
  array = undefined;
  for (const [entry, bytes, next] of entries(BYTE_LIMIT - empty)) {
    let cost = bytes + Number(array === next);
    if (part.length && size + cost > BYTE_LIMIT) {
      post(encodeMessage(nonce, reply(part, true), version));
      part = [];
      size = empty;
      cost = bytes;
    }
    size += cost;
    array = next;
    part.push(entry);
  }
  post(encodeMessage(nonce, reply(part), version));
}

const isLayer = (entry: WireLayer | WirePlace): entry is WireLayer =>
  entry.length > 3;
const isPlace = (entry: WireLayer | WirePlace): entry is WirePlace =>
  entry.length === 3;
const tail = (more?: true) => (more ? { more } : {});

/**
 * Send a list reply, under the list parts rules: in one message when it fits
 * the message cap, else in parts of whole boundaries and whole ranges, or of
 * whole layers and then whole places.
 */
export function sendList(
  nonce: string,
  body: ListReply,
  version: WireVersion,
  post: (json: string) => void,
): void {
  if (body.type === "boundaries") {
    const boundaries = body.boundaries.map(
      ({ key, ranges }) => [key, ranges.map((range) => sized(range))] as const,
    );
    sendEntries(nonce, body, version, post, {
      entries: (room) => rangeChunks(boundaries, room),
      reply: (parts, more) => ({ ...body, boundaries: parts, ...tail(more) }),
    });
  } else if (body.type === "element-boundaries") {
    const entries = body.boundaries.map((boundary) => sized(boundary));
    sendEntries(nonce, body, version, post, {
      entries: () => entries,
      reply: (boundaries, more) => ({ ...body, boundaries, ...tail(more) }),
    });
  } else {
    // The layers come first, so each part holds the next layers, then places.
    const entries: Sized<WireLayer | WirePlace>[] = [
      ...body.layers.map((layer) => sized(layer)),
      ...body.places.map((place) => sized(place, 1)),
    ];
    sendEntries(nonce, body, version, post, {
      entries: () => entries,
      reply: (parts, more) => ({
        ...body,
        layers: parts.filter(isLayer),
        places: parts.filter(isPlace),
        ...tail(more),
      }),
    });
  }
}
