/**
 * The attachments of a message that the composer writes: a chip for each
 * file over the field, and the drop zone that covers the composer while the
 * reader drags files over it. A chip shows its file's tile, name and detail,
 * the ring of its upload while that runs, and after a failure the cause with
 * Try again where a new upload can pass. Every chip ends with Remove. The
 * host gives every word and glyph, and hears each press through `onRetry`
 * and `onRemove`. A static depiction passes no callback: the controls stay
 * buttons that do nothing. A composer whose files cannot change now, such as
 * while its message goes out, disables them. A press that takes its own
 * control away moves the focus that the control held to the next control.
 */

import { createContext, useContext } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";

import { AttachmentFace } from "../agent-attachment/agent-attachment.js";
import type { AgentUploadProgress } from "../agent-attachment/agent-attachment.js";
import { AgentGlyph, filled } from "../agent-shared/agent-shared.js";
import { PlainList } from "../plain-list/plain-list.js";

export type { AgentUploadProgress } from "../agent-attachment/agent-attachment.js";

/**
 * Where an attachment of the composer stands: uploaded, uploading with its
 * progress, or failed with its cause. A failed upload that a new upload can
 * pass names its Try again, and a file that the composer refused before the
 * upload, such as one above the size limit, has none.
 */
export type AgentDraftAttachmentState =
  | { kind: "ready" }
  | { kind: "uploading"; progress: AgentUploadProgress }
  | {
      kind: "failed";
      /** The cause, such as "Upload failed". */
      cause: string;
      /** The accessible name and tooltip of Try again, where it shows. */
      retry?: string | undefined;
    };

/** One file of the message that the composer writes. */
export interface AgentDraftAttachment {
  /** The attachment's key, which `onRetry` and `onRemove` name. */
  key: string;
  name: string;
  /** The file's size in words, such as "184 KB". */
  size: string;
  /** The host's glyph of the file's kind. */
  glyph: ReactNode;
  /** The host's thumbnail of a picture, where it could draw one. */
  thumbnail?: ReactNode;
  /** The accessible name and tooltip of Remove, such as "Remove hero.png". */
  remove: string;
  state: AgentDraftAttachmentState;
}

/** The attach clip of the composer around the chips, once it is drawn. */
export const ComposerClip =
  createContext<RefObject<HTMLSpanElement | null> | null>(null);

/** A quiet glyph control at a chip's end, named by its label. */
function ChipControl({
  disabled,
  glyph,
  label,
  onPress,
}: {
  disabled: boolean;
  glyph: ReactNode;
  label: string;
  onPress: ((control: HTMLButtonElement) => void) | undefined;
}) {
  return (
    <button
      aria-label={label}
      className="mbk-agent-attachment-control mbk-reset"
      disabled={disabled}
      onClick={
        onPress &&
        (({ currentTarget }: MouseEvent<HTMLButtonElement>) =>
          onPress(currentTarget))
      }
      title={label}
      type="button"
    >
      <AgentGlyph>{glyph}</AgentGlyph>
    </button>
  );
}

/** The control at the end of a chip, which is its Remove. */
function lastControl(chip: Element | null | undefined) {
  return [...(chip?.querySelectorAll("button") ?? [])].at(-1);
}

/**
 * The chips over the composer's field, a list named by `label`, in the order
 * that the reader attached the files.
 */
export function AgentComposerAttachments({
  attachments,
  disabled = false,
  label,
  lead,
  onRemove,
  onRetry,
  removeGlyph,
  retryGlyph,
}: {
  attachments: readonly AgentDraftAttachment[];
  /** Whether the files cannot change now, which disables each control. */
  disabled?: boolean | undefined;
  /** The list's accessible name, such as "Attachments". */
  label: string;
  /** The host's chip before the files, such as the message's context. */
  lead?: ReactNode;
  /** Receives the key of the attachment whose Remove the reader pressed. */
  onRemove?: ((key: string) => void) | undefined;
  /** Receives the key of the attachment whose Try again the reader pressed. */
  onRetry?: ((key: string) => void) | undefined;
  /** The host's glyph of Remove, such as a cross. */
  removeGlyph: ReactNode;
  /** The host's glyph of Try again. */
  retryGlyph: ReactNode;
}) {
  const clip = useContext(ComposerClip);
  // Only the control that holds the focus gives it on, so a press that left
  // the focus elsewhere, such as in the field, moves nothing.
  const giveFocus = (
    control: HTMLButtonElement,
    next: HTMLElement | null | undefined,
  ) => {
    if (control.ownerDocument.activeElement === control) next?.focus();
  };
  return (
    <PlainList
      className="mbk-agent-attachments mbk-agent-composer-attachments"
      label={label}
    >
      {filled(lead) && (
        <li className="mbk-agent-attachment-item mbk-reset">{lead}</li>
      )}
      {attachments.map((attachment) => {
        const { state } = attachment;
        return (
          <li
            className="mbk-agent-attachment-item mbk-reset"
            key={attachment.key}
          >
            <span
              className="mbk-agent-attachment mbk-reset"
              data-state={state.kind}
            >
              <AttachmentFace
                detail={state.kind === "failed" ? state.cause : attachment.size}
                glyph={attachment.glyph}
                name={attachment.name}
                progress={
                  state.kind === "uploading" ? state.progress : undefined
                }
                thumbnail={attachment.thumbnail}
              />
              {state.kind === "failed" && state.retry !== undefined && (
                <ChipControl
                  disabled={disabled}
                  glyph={retryGlyph}
                  label={state.retry}
                  onPress={
                    onRetry &&
                    ((control) => {
                      giveFocus(control, lastControl(control.closest("li")));
                      onRetry(attachment.key);
                    })
                  }
                />
              )}
              <ChipControl
                disabled={disabled}
                glyph={removeGlyph}
                label={attachment.remove}
                onPress={
                  onRemove &&
                  ((control) => {
                    const chip = control.closest("li");
                    giveFocus(
                      control,
                      lastControl(chip?.nextElementSibling) ??
                        lastControl(chip?.previousElementSibling) ??
                        clip?.current?.querySelector("button"),
                    );
                    onRemove(attachment.key);
                  })
                }
              />
            </span>
          </li>
        );
      })}
    </PlainList>
  );
}

/**
 * What covers the composer while the reader drags files over it: the host's
 * glyph and its words, such as "Drop files to attach".
 */
export function AgentDropZone({
  glyph,
  label,
}: {
  glyph: ReactNode;
  label: string;
}) {
  return (
    <span className="mbk-agent-drop mbk-reset">
      <AgentGlyph>{glyph}</AgentGlyph>
      <span className="mbk-reset">{label}</span>
    </span>
  );
}
