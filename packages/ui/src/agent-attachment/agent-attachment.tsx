/**
 * The face that every attachment chip of the Agent tab shares, in the
 * composer and in the log: a square tile with the host's thumbnail of a
 * picture, or the host's glyph of the file's kind, then the file's name over
 * a quiet detail line, such as its size. While the file uploads, a ring over
 * the tile shows the progress. The composer's chips and the log's chips add
 * their own controls around this face.
 */

import type { ReactNode } from "react";

import { AgentGlyph, filled } from "../agent-shared/agent-shared.js";

/** The progress of an upload, which the ring over the tile shows. */
export interface AgentUploadProgress {
  /** The share of the file that has arrived, from 0 to 1. */
  done: number;
  /** The ring's accessible name, such as "Uploading". */
  label: string;
}

/** The diameter of the ring and the radius of its circle. */
const ringBox = 20;
const ringRadius = 8;

/**
 * The ring of an upload: a track and the arc of the share that has arrived,
 * as a progress bar from 0 to 100 that assistive technology reads.
 */
function ProgressRing({ progress }: { progress: AgentUploadProgress }) {
  const percent = Math.round(Math.min(Math.max(progress.done, 0), 1) * 100);
  const centre = ringBox / 2;
  return (
    <span
      aria-label={progress.label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      className="mbk-agent-attachment-ring mbk-reset"
      role="progressbar"
    >
      <svg aria-hidden="true" viewBox={`0 0 ${ringBox} ${ringBox}`}>
        <circle
          className="mbk-agent-attachment-ring-track"
          cx={centre}
          cy={centre}
          r={ringRadius}
        />
        <circle
          className="mbk-agent-attachment-ring-arc"
          cx={centre}
          cy={centre}
          pathLength={100}
          r={ringRadius}
          strokeDasharray={`${percent} 100`}
          transform={`rotate(-90 ${centre} ${centre})`}
        />
      </svg>
    </span>
  );
}

/**
 * The tile and the words of one chip. `thumbnail` wins over `glyph`: a host
 * gives a thumbnail only for a picture that it could draw.
 */
export function AttachmentFace({
  detail,
  glyph,
  name,
  progress,
  thumbnail,
}: {
  /** The quiet line under the name, such as "184 KB" or "Upload failed". */
  detail: string;
  /** The host's glyph of the file's kind, which assistive technology skips. */
  glyph: ReactNode;
  name: string;
  progress?: AgentUploadProgress | undefined;
  /**
   * The host's thumbnail of a picture, such as its image of a scaled copy,
   * which fills the tile. The name beside it names the file, so assistive
   * technology skips it.
   */
  thumbnail?: ReactNode;
}) {
  return (
    <>
      <span className="mbk-agent-attachment-tile mbk-reset">
        {filled(thumbnail) ? (
          <span
            aria-hidden="true"
            className="mbk-agent-attachment-thumbnail mbk-reset"
          >
            {thumbnail}
          </span>
        ) : (
          <AgentGlyph>{glyph}</AgentGlyph>
        )}
        {progress && <ProgressRing progress={progress} />}
      </span>
      <span className="mbk-agent-attachment-text mbk-reset">
        <span className="mbk-agent-attachment-name mbk-reset" dir="auto">
          {name}
        </span>
        <span className="mbk-agent-attachment-detail mbk-reset">{detail}</span>
      </span>
    </>
  );
}
