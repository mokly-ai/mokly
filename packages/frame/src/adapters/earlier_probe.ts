import { boundedJson, object, shape } from "../probe/values.js";

/**
 * The wire versions of the frame probe that earlier Mokly releases embed in
 * their pages. A page built with such a release answers only a handshake of
 * its own version. The adapter runs sessions of versions 10 through 4
 * and rejects a page of version 3.
 */
export type EarlierVersion = (typeof EARLIER_VERSIONS)[number];

const CHANNEL = "mokly-frame-probe";
const EARLIER_VERSIONS = [10, 9, 8, 7, 6, 5, 4, 3] as const;

const message = (version: EarlierVersion, nonce: string, type: string) =>
  JSON.stringify({ channel: CHANNEL, version, nonce, type });

/**
 * The earlier handshakes in descending version order. The version 3
 * `dispose` stops the work its handshake started as that mount will reject.
 */
export const earlierHandshake = (nonce: string): readonly string[] => [
  ...EARLIER_VERSIONS.map((version) => message(version, nonce, "hello")),
  message(3, nonce, "dispose"),
];

/**
 * The earlier version whose probe answered this mount's handshake, or
 * `undefined` when the message is no such answer.
 */
export const earlierReady = (
  data: unknown,
  nonce: string,
): EarlierVersion | undefined => {
  const value = boundedJson(data);
  if (
    !object(value) ||
    !shape(value, 4) ||
    value.channel !== CHANNEL ||
    value.nonce !== nonce ||
    value.type !== "ready"
  )
    return;
  return EARLIER_VERSIONS.find((version) => value.version === version);
};
