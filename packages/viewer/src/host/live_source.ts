const liveSource = Symbol("ViewerLiveSource");

/** The origin of a Serve that an embedded viewer can follow. */
export interface ViewerLiveSource {
  readonly origin: string;
  readonly [liveSource]: true;
}

/** Create a source for the live routes of Serve. */
export function serveLiveSource({
  origin,
}: {
  origin: string | URL;
}): ViewerLiveSource {
  const address = typeof origin === "string" ? origin : origin.href;
  // Check the input before URL parsing can remove a dot segment, empty
  // userinfo, or another part that does not belong to an origin.
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(address))
    throw new TypeError("Expected an HTTP(S) origin.");
  return Object.freeze({
    origin: new URL(address).origin,
    [liveSource]: true as const,
  });
}

/**
 * A host's start of a Serve of the shown stored catalogue. The viewer offers
 * the Props form over the stored frames, holds each edit, and sends the held
 * edits once the host gives it the live source of the same catalogue.
 */
export interface ViewerLiveStart {
  state: "idle" | "starting" | "failed" | "unavailable";
  /** The note of read-only Props while `state` is `unavailable`. */
  reason?: string;
  start(): void;
}
