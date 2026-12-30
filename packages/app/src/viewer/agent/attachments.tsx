import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, ReactNode } from "react";

import {
  AgentComposerAttachments,
  AgentDropZone,
} from "@mokly/ui/agent-composer";
import type { AgentDraftAttachment } from "@mokly/ui/agent-composer";
import { AgentPromptAttachments } from "@mokly/ui/agent-log";

import { AgentIcon } from "../../components/agent-icons";
import type { AgentAttachment } from "../../data/agent-attachments";
import { sizeWords } from "../panels/feedback-files";
import type { FileKind } from "../panels/feedback-files";

import { AttachmentView } from "./attachment-view";
import { ContextChip } from "./context";
import { attachmentCopy } from "./copy";
import { pastedDraftFiles } from "./draft-files";
import type { DraftFile } from "./draft-files";
import type { MessageContext } from "./message-context";
import { chipEdge, scaledPicture } from "./picture";
import type { Picture } from "./picture";
import { useComposerDrop } from "./use-composer-drop";
import type { ComposerFiles } from "./use-draft-files";
import type { MessageContextState } from "./use-message-context";

/**
 * The files of a message: the chips over a composer's field, the area of the
 * composer that takes a paste and a drop, and the chips under a sent message.
 * The Agent tab and the New thread box share the composer's parts.
 */

const kindSize = 16;
const controlSize = 14;

/** A picture that fills its chip's tile. The chip's name names it. */
function chipPicture(address: string) {
  return <img className="fo-agent-chip-picture" src={address} alt="" />;
}

/** The cause that a chip gives in place of its size, if its file has one. */
function causeOf(file: DraftFile): string | undefined {
  switch (file.state.kind) {
    case "failed":
      return attachmentCopy.failed;
    case "too-large":
      return attachmentCopy.tooLarge;
    default:
      return undefined;
  }
}

function chipState(file: DraftFile): AgentDraftAttachment["state"] {
  const { state } = file;
  if (state.kind === "uploading")
    return {
      kind: "uploading",
      progress: { done: state.done, label: attachmentCopy.uploading },
    };
  const cause = causeOf(file);
  if (cause === undefined) return { kind: "ready" };
  return {
    kind: "failed",
    cause,
    ...(state.kind === "failed"
      ? { retry: attachmentCopy.retry(file.source.name) }
      : {}),
  };
}

function draftChip(file: DraftFile): AgentDraftAttachment {
  const { key, source, kind, thumbnail } = file;
  return {
    key,
    name: source.name,
    size: sizeWords(source.size),
    glyph: <AgentIcon name={kind} size={kindSize} />,
    thumbnail: thumbnail !== undefined && chipPicture(thumbnail),
    remove: attachmentCopy.remove(source.name),
    state: chipState(file),
  };
}

/**
 * The chips over the field: the message's context first, then its files, or
 * nothing while the message has neither. `disabled` holds the files while
 * their message goes out, but not while old files upload again for it: Remove
 * then stops the send, so an upload that stalls cannot hold the message.
 */
export function composerChips(
  context: MessageContextState | undefined,
  files: ComposerFiles,
  disabled: boolean,
): ReactNode {
  const given = context?.context;
  if (given === undefined && files.files.length === 0) return undefined;
  const removeContext = () => {
    files.stop();
    context?.remove();
  };
  return (
    <AgentComposerAttachments
      attachments={files.files.map(draftChip)}
      disabled={disabled && !files.renewing}
      label={attachmentCopy.list}
      lead={given && <ContextChip context={given} onRemove={removeContext} />}
      removeGlyph={<AgentIcon name="remove" size={controlSize} />}
      retryGlyph={<AgentIcon name="retry" size={controlSize} />}
      onRemove={files.remove}
      onRetry={files.retry}
    />
  );
}

/**
 * The composer's area, which takes a paste and a drop of files. It draws no
 * box, and it says each file that holds the send, and why, to a reader who
 * does not see the chip. `children` gets the drop zone while files are over
 * the composer.
 */
export function AttachArea({
  files,
  disabled,
  children,
}: {
  files: ComposerFiles;
  /** Whether the message goes out now, so that nothing joins it. */
  disabled: boolean;
  children: (drop: ReactNode) => ReactNode;
}) {
  const { over, handlers } = useComposerDrop(disabled, files.add);
  const paste = (event: ClipboardEvent) => {
    if (disabled) return;
    const pasted = pastedDraftFiles(
      event.clipboardData,
      files.files.map((file) => file.source.name),
    );
    if (pasted.length === 0) return;
    event.preventDefault();
    files.add(pasted);
  };
  return (
    <div className="fo-agent-attach-area" onPaste={paste} {...handlers}>
      {children(
        over && (
          <AgentDropZone
            glyph={<AgentIcon name="drop" size={kindSize} />}
            label={attachmentCopy.drop}
          />
        ),
      )}
      <p className="fo-sr-only" role="status">
        {files.files
          .flatMap((file) => {
            const cause = causeOf(file);
            return cause === undefined ? [] : [`${file.source.name}: ${cause}`];
          })
          .join(". ")}
      </p>
    </div>
  );
}

/** Reads the bytes of an attachment of the shown session. */
export type AttachmentRead = (
  attachmentId: string,
  signal: AbortSignal,
) => Promise<Blob>;

/** The kind of a sent file, by the type that Mokly read from its bytes. */
function sentKind({ mediaType }: AgentAttachment): FileKind {
  switch (mediaType) {
    case "image/png":
    case "image/jpeg":
    case "image/gif":
    case "image/webp":
      return "picture";
    case "text/plain; charset=utf-8":
      return "text";
    default:
      return "file";
  }
}

/** The scaled copy of each picture by its ID, null after a failed load. */
function usePictures(
  attachments: readonly AgentAttachment[],
  read: AttachmentRead | undefined,
): Readonly<Record<string, Picture | null>> {
  const [pictures, setPictures] = useState<
    Readonly<Record<string, Picture | null>>
  >({});
  const latest = useRef(read);
  latest.current = read;
  const ids = attachments
    .filter((attachment) => sentKind(attachment) === "picture")
    .map(({ attachmentId }) => attachmentId)
    .join(" ");
  useEffect(() => {
    const load = latest.current;
    if (ids === "" || load === undefined) return;
    const stop = new AbortController();
    for (const id of ids.split(" "))
      void load(id, stop.signal)
        .then((file) => scaledPicture(file, chipEdge))
        .catch(() => null)
        .then((picture) => {
          if (!stop.signal.aborted)
            setPictures((held) => ({ ...held, [id]: picture }));
        });
    return () => stop.abort();
  }, [ids]);
  return pictures;
}

/**
 * The chips under a sent message: its context, then its files. A press on a
 * picture that loaded opens it larger, and no other chip opens anything.
 */
export function SentChips({
  context,
  attachments,
  read,
}: {
  context: MessageContext | null;
  attachments: readonly AgentAttachment[];
  read: AttachmentRead | undefined;
}) {
  const pictures = usePictures(attachments, read);
  const [opened, setOpened] = useState<string>();
  if (context === null && attachments.length === 0) return null;
  const shown = attachments.find(({ attachmentId }) => attachmentId === opened);
  const picture = opened === undefined ? undefined : pictures[opened];
  return (
    <>
      <AgentPromptAttachments
        attachments={attachments.map((attachment) => {
          const { attachmentId, name, sizeBytes } = attachment;
          const thumbnail = pictures[attachmentId];
          return {
            key: attachmentId,
            name,
            size: sizeWords(sizeBytes),
            glyph: (
              <AgentIcon
                name={thumbnail === null ? "pictureOff" : sentKind(attachment)}
                size={kindSize}
              />
            ),
            thumbnail: thumbnail && chipPicture(thumbnail.address),
          };
        })}
        label={attachmentCopy.list}
        lead={context && <ContextChip context={context} />}
        onOpen={setOpened}
      />
      {shown && picture && read && (
        <AttachmentView
          key={shown.attachmentId}
          attachment={shown}
          thumbnail={picture}
          read={read}
          onClose={() => setOpened(undefined)}
        />
      )}
    </>
  );
}
