import type { ReactNode } from "react";

import { mockLink } from "@mokly/mokly";
import { AgentComposerAttachments } from "@mokly/ui/agent-composer";
import type {
  AgentDraftAttachment,
  AgentDraftAttachmentState,
} from "@mokly/ui/agent-composer";
import { AgentPromptAttachments } from "@mokly/ui/agent-log";

import {
  attachedFiles,
  attachmentCopy,
} from "../../../fixtures/agent-attachments";
import type {
  AttachedFile,
  AttachmentKind,
} from "../../../fixtures/agent-attachments";
import { AgentGlyph } from "../agent-icons";
import type { AgentGlyphName } from "../agent-icons";

import type { ComposerAttachments } from "./agent-composer";
import { SamplePicture } from "./sample-screen";

/**
 * The chips of attached files, in the package's parts with the panel's
 * glyphs and words: the chips over the composer's field, which the Agent
 * tab and the New branch dialog share, and the chips under a sent message.
 */

const copy = attachmentCopy;

/** The glyph of each kind of file, where its chip has no thumbnail. */
const kindGlyphs = {
  picture: "picture",
  text: "text",
  file: "file",
} as const satisfies Record<AttachmentKind, AgentGlyphName>;

/**
 * Where a file of the composer stands: uploaded, uploading with the share
 * that has arrived, failed, or refused before the upload because it is above
 * the size limit.
 */
export type DraftChip =
  | { file: AttachedFile; state: "ready" | "failed" | "too-large" }
  | { file: AttachedFile; state: "uploading"; done: number };

/** Whether a chip holds the send: until its file has uploaded. */
export function holdsSend(chips: readonly DraftChip[]): boolean {
  return chips.some((chip) => chip.state !== "ready");
}

/** The package's state of a chip, with its words. */
function draftState(chip: DraftChip): AgentDraftAttachmentState {
  switch (chip.state) {
    case "ready":
      return { kind: "ready" };
    case "uploading":
      return {
        kind: "uploading",
        progress: { done: chip.done, label: copy.uploading },
      };
    case "failed":
      return {
        kind: "failed",
        cause: copy.failed,
        retry: copy.retry(chip.file.name),
      };
    case "too-large":
      return { kind: "failed", cause: copy.tooLarge };
  }
}

/** The thumbnail of a picture file: its screenshot, cut to the tile. */
function thumbnailOf(file: AttachedFile) {
  return file.picture === undefined ? undefined : (
    <SamplePicture scheme={file.picture} fit="cover" />
  );
}

/** A file's kind glyph at the chip's size. */
function kindGlyph(file: AttachedFile) {
  return <AgentGlyph name={kindGlyphs[file.kind]} size={16} />;
}

/** The package's attachment of a chip of the composer. */
function draftAttachment(chip: DraftChip): AgentDraftAttachment {
  const { file } = chip;
  const thumbnail = thumbnailOf(file);
  return {
    key: file.key,
    name: file.name,
    size: file.size,
    glyph: kindGlyph(file),
    ...(thumbnail === undefined ? {} : { thumbnail }),
    remove: copy.remove(file.name),
    state: draftState(chip),
  };
}

/**
 * The chips over the composer's field, in the order that the reader attached
 * the files. Their controls stay buttons, because each press changes only
 * the composer.
 */
export function DraftChips({
  chips,
  lead,
}: {
  chips: readonly DraftChip[];
  /** The chip of the message's context, first in the row. */
  lead?: ReactNode;
}) {
  return (
    <AgentComposerAttachments
      lead={lead}
      attachments={chips.map(draftAttachment)}
      label={copy.list}
      removeGlyph={<AgentGlyph name="remove" size={14} />}
      retryGlyph={<AgentGlyph name="retry" size={14} />}
    />
  );
}

/**
 * The chips under a sent message. A picture's chip leads to `opens`, the
 * drawing of its larger view, where the drawing has one. A picture whose
 * thumbnail could not load, as `unloaded` says, shows the glyph of a missing
 * picture and opens nothing.
 */
export function SentChips({
  files,
  lead,
  opens,
  unloaded = false,
}: {
  files: readonly AttachedFile[];
  /** The chip of the message's context, first in the row. */
  lead?: ReactNode;
  opens?: string;
  unloaded?: boolean;
}) {
  return (
    <AgentPromptAttachments
      label={copy.list}
      lead={lead}
      attachments={files.map((file) => {
        const thumbnail = unloaded ? undefined : thumbnailOf(file);
        return {
          key: file.key,
          name: file.name,
          size: file.size,
          glyph:
            unloaded && file.kind === "picture" ? (
              <AgentGlyph name="pictureOff" size={16} />
            ) : (
              kindGlyph(file)
            ),
          ...(thumbnail === undefined ? {} : { thumbnail }),
          ...(thumbnail === undefined || opens === undefined
            ? {}
            : { href: mockLink(opens) }),
        };
      })}
    />
  );
}

/** A chip whose file has uploaded. */
function ready(file: AttachedFile): DraftChip {
  return { file, state: "ready" };
}

const { shot, log, recording, pastedText, pastedImage } = attachedFiles;

/**
 * What the composer holds of its attachments in each drawing of the Agent
 * tab and of the New branch dialog: the screenshot and the console log that
 * the clip picked, the log while it uploads, after its upload failed, and
 * with a recording above the size limit beside them, the two chips under a
 * blank field, the files of a long paste of text and of a pasted
 * screenshot, and the drop zone while files are dragged over the composer.
 */
export const composerDrafts = {
  picked: { chips: [ready(shot), ready(log)] },
  uploading: {
    chips: [ready(shot), { file: log, state: "uploading", done: 0.42 }],
  },
  failed: { chips: [ready(shot), { file: log, state: "failed" }] },
  "too-large": {
    chips: [ready(shot), ready(log), { file: recording, state: "too-large" }],
  },
  "no-text": { chips: [ready(shot), ready(log)] },
  paste: { chips: [ready(pastedText), ready(pastedImage)] },
  drop: { drop: true },
} as const satisfies Record<string, ComposerAttachments>;

/** The name of a drawing of the composer's attachments. */
export type ComposerDraft = keyof typeof composerDrafts;
