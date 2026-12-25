/**
 * The attachments of a sent message in the log, and the larger view of a
 * picture. A chip under the message shows each file's tile, name and size.
 * The chip of a picture with a thumbnail opens the larger view: a button that
 * reports its key through `onOpen`, or, in a static depiction, a link to the
 * host's `href`. Every other chip opens nothing. The host gives every word,
 * glyph, picture and address.
 */

import type { ReactNode } from "react";

import { AttachmentFace } from "../agent-attachment/agent-attachment.js";
import { filled } from "../agent-shared/agent-shared.js";
import { PlainList } from "../plain-list/plain-list.js";

/** One file of a sent message. */
export interface AgentSentAttachment {
  /** The attachment's key, which `onOpen` names. */
  key: string;
  name: string;
  /** The file's size in words, such as "184 KB". */
  size: string;
  /**
   * The host's glyph of the file's kind, which shows where the chip has no
   * thumbnail, such as for a picture whose thumbnail could not load.
   */
  glyph: ReactNode;
  /** The host's thumbnail of a picture, where it could draw one. */
  thumbnail?: ReactNode;
  /**
   * The address of the larger view, which a static depiction draws as the
   * chip's link. Only a chip with a thumbnail opens it.
   */
  href?: string | undefined;
}

/** One chip: a control that opens the picture, or the face alone. */
function SentChip({
  attachment,
  onOpen,
}: {
  attachment: AgentSentAttachment;
  onOpen: ((key: string) => void) | undefined;
}) {
  const face = (
    <AttachmentFace
      detail={attachment.size}
      glyph={attachment.glyph}
      name={attachment.name}
      thumbnail={attachment.thumbnail}
    />
  );
  if (!filled(attachment.thumbnail))
    return <span className="mbk-agent-attachment mbk-reset">{face}</span>;
  if (attachment.href !== undefined)
    return (
      <a className="mbk-agent-attachment mbk-reset" href={attachment.href}>
        {face}
      </a>
    );
  return (
    <button
      className="mbk-agent-attachment mbk-reset"
      onClick={() => onOpen?.(attachment.key)}
      type="button"
    >
      {face}
    </button>
  );
}

/**
 * The chips under a sent message, at the log's end with the message, as a
 * list named by `label`, in the order of the message's attachments.
 */
export function AgentPromptAttachments({
  attachments,
  label,
  lead,
  onOpen,
}: {
  attachments: readonly AgentSentAttachment[];
  /** The list's accessible name, such as "Attachments". */
  label: string;
  /** The host's chip before the files, such as the message's context. */
  lead?: ReactNode;
  /** Receives the key of the picture whose chip the reader pressed. */
  onOpen?: ((key: string) => void) | undefined;
}) {
  return (
    <PlainList
      className="mbk-agent-attachments mbk-agent-sent-attachments"
      label={label}
    >
      {filled(lead) && (
        <li className="mbk-agent-attachment-item mbk-reset">{lead}</li>
      )}
      {attachments.map((attachment) => (
        <li
          className="mbk-agent-attachment-item mbk-reset"
          key={attachment.key}
        >
          <SentChip attachment={attachment} onOpen={onOpen} />
        </li>
      ))}
    </PlainList>
  );
}

/**
 * The larger view of a picture, which the host's dialog holds: the host's
 * picture, such as its image with the file's name as its text, centred on
 * the muted surface. The host scales its picture down to fit.
 */
export function AgentPictureView({ picture }: { picture: ReactNode }) {
  return <figure className="mbk-agent-picture mbk-reset">{picture}</figure>;
}
