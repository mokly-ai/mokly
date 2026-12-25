import { Action } from "../components/action";
import { AgentIcon } from "../components/agent-icons";

import type { LatestOffer } from "./latest";

/**
 * View latest, the one action of the offer. Nothing moves the reader to the
 * newer commit without this press, because moving a reader mid-read loses
 * their place.
 */
function ViewLatest({
  onOpen,
  place,
}: {
  onOpen: () => void;
  place: "bar" | "note";
}) {
  return (
    <Action
      label="View latest"
      tone="secondary"
      size="sm"
      singleLine
      onPress={onOpen}
      testID={place === "bar" ? "view-latest" : "view-latest-note"}
    />
  );
}

/** What the offer says of the commit, its short SHA first, in mono. */
const words = {
  waiting: " getting ready",
  ready: " is ready",
  failed: " couldn’t get ready",
} as const satisfies Record<LatestOffer["state"], string>;

function LatestWords({
  sha,
  state,
}: {
  sha: string;
  state: LatestOffer["state"];
}) {
  return (
    <span className="fo-latest-words">
      <span className="mono-value">{sha}</span>
      {words[state]}
    </span>
  );
}

/**
 * The status while the commit gets ready: a turning glyph and the words,
 * which assistive technology hears when they change.
 */
function Waiting({ sha }: { sha: string }) {
  return (
    <span className="fo-latest-status" role="status">
      <AgentIcon name="running" size={14} />
      <LatestWords sha={sha} state="waiting" />
    </span>
  );
}

/**
 * The full bar's offer, beside the pill: the status while the commit gets
 * ready, View latest alone once it is ready, and the words with View latest
 * after it could not get ready, which opens the commit, whose stage says why.
 */
export function LatestInBar({ offer }: { offer: LatestOffer }) {
  const { sha, state, open } = offer;
  if (state === "waiting")
    return sha === undefined ? null : <Waiting sha={sha} />;
  if (open === undefined) return null;
  if (state === "ready" || sha === undefined)
    return <ViewLatest onOpen={open} place="bar" />;
  return (
    <span className="fo-latest-status fo-latest-failed">
      <LatestWords sha={sha} state={state} />
      <ViewLatest onOpen={open} place="bar" />
    </span>
  );
}

/**
 * The compact bar's offer, which has no room beside the pill: a small note
 * centred above the dock of a phone and above the canvas controls of a narrow
 * window, in the same three states. Only the note takes a press, so the
 * reader still pans and picks the screens around it.
 */
export function LatestNote({ offer }: { offer: LatestOffer }) {
  const { sha, state, open } = offer;
  if (sha === undefined) return null;
  return (
    <div className="fo-latest-note-place">
      <span className="fo-agent-stage-note">
        {state === "waiting" || open === undefined ? (
          <Waiting sha={sha} />
        ) : (
          <>
            <LatestWords sha={sha} state={state} />
            <ViewLatest onOpen={open} place="note" />
          </>
        )}
      </span>
    </div>
  );
}
