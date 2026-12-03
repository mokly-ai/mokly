import { boundedJson, object, shape } from "../probe/values.js";

/**
 * The wire versions of the frame probe that earlier Mokly releases embed in
 * their pages. A page built with such a release answers only a handshake of
 * its own version. The adapter runs a session of version 5, whose probe lacks
 * only the external link report, and of version 4, whose probe also lacks the
 * plain-wheel forwarding and the press report. It rejects a page of version 3.
 */
export type EarlierVersion = 3 | 4 | 5;

const CHANNEL = "mokly-frame-probe";

const message = (version: EarlierVersion, nonce: string, type: string) =>
  JSON.stringify({ channel: CHANNEL, version, nonce, type });

/**
 * The handshakes of the earlier probes: the version 5 and version 4 `hello`,
 * then the version 3 `hello` and, right after it, its disposal. A current
 * probe ignores all four. A version 5 or version 4 probe answers its `hello`
 * with `ready` and runs the session. A version 3 probe answers with `ready`
 * and then stops the work that the handshake started, because the mount never
 * runs its session.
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
  return value.version === 3 || value.version === 4 || value.version === 5
    ? value.version
    : undefined;
};
