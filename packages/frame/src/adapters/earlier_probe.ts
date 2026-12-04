import { boundedJson, object, shape } from "../probe/values.js";

/**
 * The wire versions of the frame probe that earlier Mokly releases embed in
 * their pages. A page built with such a release answers only a handshake of
 * its own version. The adapter runs sessions of versions 5 and 4. It rejects
 * a page of version 3.
 */
export type EarlierVersion = 3 | 4 | 5;

const CHANNEL = "mokly-frame-probe";

const message = (version: EarlierVersion, nonce: string, type: string) =>
  JSON.stringify({ channel: CHANNEL, version, nonce, type });

/**
 * The handshakes of the earlier probes. A version 5 or 4 probe answers its
 * `hello` with `ready` and runs the session. A version 3 probe answers with
 * `ready` and then stops the work that the handshake started. The mount
 * runs no version 3 session.
 */
export const earlierHandshake = (nonce: string): readonly string[] => [
  message(5, nonce, "hello"),
  message(4, nonce, "hello"),
  message(3, nonce, "hello"),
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
  const { version } = value;
  if (version === 3 || version === 4 || version === 5) return version;
};
