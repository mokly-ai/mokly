/**
 * The frame of the Agent tab's composer: the host's attachments over the
 * host's message field, over a foot that holds the host's attach clip, the
 * host's model menu, and at the foot's end the host's send controls. While
 * the reader drags files over the composer, the host's drop zone covers it.
 * The frame takes no word of its own, so a
 * dialog that writes a first message, such as a new branch's, reuses it. A
 * face draws what the host's model menu shows inside it.
 * `agent-composer-attachments.tsx` draws the attachments and the drop zone.
 */

import { useRef } from "react";
import type { ReactNode } from "react";

import { AgentGlyph, filled } from "../agent-shared/agent-shared.js";

import { ComposerClip } from "./agent-composer-attachments.js";

export {
  AgentComposerAttachments,
  AgentDropZone,
  type AgentDraftAttachment,
  type AgentDraftAttachmentState,
  type AgentUploadProgress,
} from "./agent-composer-attachments.js";

/**
 * Where the composer stands: `panel` under the log with the panel's inset,
 * `box` as the box alone inside a host's frame that keeps the inset, such as
 * a refusal around the composer, and `plain` as the field over the foot
 * without a box, such as in a dialog's body.
 */
export type AgentComposerFrame = "box" | "panel" | "plain";

export function AgentComposer({
  attach,
  attachments,
  drop,
  end,
  field,
  frame = "panel",
  model,
}: {
  /** The host's attach clip. */
  attach?: ReactNode;
  /**
   * The host's attachments of the message, such as its
   * `AgentComposerAttachments`, over the field.
   */
  attachments?: ReactNode;
  /**
   * The host's drop zone, such as its `AgentDropZone`, which covers the
   * composer while the reader drags files over it.
   */
  drop?: ReactNode;
  /** The host's controls at the foot's end, such as Stop and Send. */
  end?: ReactNode;
  /** The host's message field. */
  field: ReactNode;
  frame?: AgentComposerFrame | undefined;
  /** The host's model menu. */
  model?: ReactNode;
}) {
  const clip = useRef<HTMLSpanElement>(null);
  const content = (
    <ComposerClip value={clip}>
      {attachments}
      {field}
      <div className="mbk-agent-composer-foot mbk-reset">
        {filled(attach) && (
          <span className="mbk-agent-attach mbk-reset" ref={clip}>
            {attach}
          </span>
        )}
        {model}
        {filled(end) && (
          <span className="mbk-agent-composer-end mbk-reset">{end}</span>
        )}
      </div>
      {filled(drop) && (
        <div className="mbk-agent-composer-drop mbk-reset">{drop}</div>
      )}
    </ComposerClip>
  );
  if (frame === "plain")
    return <div className="mbk-agent-composer-plain mbk-reset">{content}</div>;
  const box = <div className="mbk-agent-composer-box mbk-reset">{content}</div>;
  if (frame === "box") return box;
  return <div className="mbk-agent-composer mbk-reset">{box}</div>;
}

/**
 * The face of the model menu, which the host's menu control draws as its
 * content: the model in ink, its effort in muted ink, and the host's
 * chevron. The host's control names itself, such as "Model and effort:
 * Opus, High".
 */
export function AgentModelFace({
  chevron,
  effort,
  model,
}: {
  /** The host's chevron, which assistive technology skips. */
  chevron: ReactNode;
  effort: string;
  model: string;
}) {
  return (
    <span className="mbk-agent-model mbk-reset">
      <span className="mbk-agent-model-name mbk-reset">{model}</span>
      <span className="mbk-reset">{effort}</span>
      <AgentGlyph>{chevron}</AgentGlyph>
    </span>
  );
}
