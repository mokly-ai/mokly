import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The newest commit of the open branch, while the stage shows an earlier
 * one: it gets ready behind the stage, it is ready, or it could not get
 * ready, because its build or its live start failed. Nothing moves the
 * reader to it without a press.
 */
export interface LatestCommit {
  sha: string;
  state: "waiting" | "ready" | "failed";
}

/**
 * View latest, the one action of the offer, as the bar's Button: the full
 * bar's and the note's each have their own instance.
 */
function ViewLatest({ place }: { place: "bar" | "note" }) {
  return (
    <Action
      instance={"viewer-view-latest-" + place}
      label="View latest"
      tone="secondary"
      size="sm"
      singleLine
    />
  );
}

/** What the offer says of the commit, its short SHA first, in mono. */
function LatestWords({ latest }: { latest: LatestCommit }) {
  const words = {
    waiting: " getting ready",
    ready: " is ready",
    failed: " couldn’t get ready",
  } as const;
  return (
    <span className="fo-latest-words">
      <span className="mono-value">{latest.sha}</span>
      {words[latest.state]}
    </span>
  );
}

/**
 * The status while the commit gets ready: a turning glyph and the words,
 * which assistive technology hears when they change.
 */
function Waiting({ latest }: { latest: LatestCommit }) {
  return (
    <span className="fo-latest-status" role="status">
      <span className="fo-agent-spinner">
        <AgentGlyph name="running" size={14} />
      </span>
      <LatestWords latest={latest} />
    </span>
  );
}

/**
 * The full bar's offer, beside the pill: the status while the commit gets
 * ready, View latest alone once it is ready, and the words with View latest
 * after it could not get ready. View latest then opens the commit, whose
 * stage says why and offers its own way on.
 */
export function LatestInBar({ latest }: { latest: LatestCommit }) {
  if (latest.state === "waiting") return <Waiting latest={latest} />;
  if (latest.state === "ready") return <ViewLatest place="bar" />;
  return (
    <span className="fo-latest-status fo-latest-failed">
      <LatestWords latest={latest} />
      <ViewLatest place="bar" />
    </span>
  );
}

/**
 * The compact bar's offer, which has no room beside the pill: a small note
 * centred above the dock of a phone and above the canvas controls of a
 * narrow window, in the same three states. A desktop drawing draws it for
 * its compact bar only, under the switch in `viewer-bar.css`.
 */
export function LatestNote({
  latest,
  viewport,
}: {
  latest: LatestCommit;
  viewport: "mobile" | "desktop";
}) {
  return (
    <div
      className={
        "fo-latest-note-place" +
        (viewport === "desktop" ? " fo-compact-bar-only" : "")
      }
    >
      <span className="fo-agent-stage-note">
        {latest.state === "waiting" ? (
          <Waiting latest={latest} />
        ) : (
          <>
            <LatestWords latest={latest} />
            <ViewLatest place="note" />
          </>
        )}
      </span>
    </div>
  );
}
