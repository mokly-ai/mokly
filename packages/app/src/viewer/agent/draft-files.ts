import { requestId } from "../../api/client";
import { attachmentBytes } from "../../data/agent-attachments";
import { isPicture } from "../panels/feedback-files";
import type { FileKind } from "../panels/feedback-files";

import { chipEdge, scaledPicture } from "./picture";
import type { UploadStart } from "./upload-age";

/**
 * The files of a message that the composer writes, before its send: what
 * each one is, and which files a paste gives. `agent-sessions-attachments.md`
 * gives the rules.
 */

/** A file that Mokly has, until its upload expires. */
export interface UploadedFile {
  kind: "ready";
  attachmentId: string;
  started: UploadStart;
}

/**
 * Where a file stands on its way to Mokly. `earlier` is the old upload of a
 * file that uploads again.
 */
export type DraftFileState =
  | { kind: "uploading"; done: number; earlier?: UploadedFile }
  | UploadedFile
  | { kind: "failed" }
  | { kind: "too-large" };

/** One file that the reader attached. */
export interface DraftFile {
  key: string;
  source: File;
  kind: FileKind;
  /** The address of a picture's scaled copy, once the browser drew it. */
  thumbnail?: string;
  state: DraftFileState;
}

/** A file as the reader attached it. A file above the limit never uploads. */
export function draftFile(source: File): DraftFile {
  return {
    key: requestId(),
    source,
    kind: "file",
    state:
      source.size > attachmentBytes
        ? { kind: "too-large" }
        : { kind: "uploading", done: 0 },
  };
}

/** The first bytes of a file, which say what it is. */
const headBytes = 4_096;

/** Whether the bytes start a text: UTF-8 with no NUL byte, as the API checks. */
function isText(head: Uint8Array): boolean {
  if (head.includes(0)) return false;
  try {
    // The head can end inside a character, which a stream allows.
    new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * What the first bytes of the file say that it is, with the thumbnail of a
 * picture. The name and the type that the device gives can be wrong.
 */
export async function fileFacts(
  source: File,
): Promise<Pick<DraftFile, "kind" | "thumbnail">> {
  let head: Uint8Array;
  try {
    head = new Uint8Array(await source.slice(0, headBytes).arrayBuffer());
  } catch {
    return { kind: "file" };
  }
  if (!isPicture(head)) return { kind: isText(head) ? "text" : "file" };
  if (source.size > attachmentBytes) return { kind: "picture" };
  try {
    const { address } = await scaledPicture(source, chipEdge);
    return { kind: "picture", thumbnail: address };
  } catch {
    return { kind: "picture" };
  }
}

const longCharacters = 2_000;
const longLines = 40;

/** Whether a pasted text is too long for the field, so it becomes a file. */
function isLong(text: string): boolean {
  return (
    [...text].length >= longCharacters ||
    text.replace(/\r?\n$/, "").split(/\r\n|\r|\n/).length >= longLines
  );
}

/** `stem`, or `stem 2` and so on: the first that no taken name has. */
function numbered(stem: string, taken: readonly string[]): string {
  const stems = taken.map((name) => name.replace(/\.[^.]*$/, ""));
  let name = stem;
  for (let next = 2; stems.includes(name); next += 1) name = `${stem} ${next}`;
  return name;
}

/** The ending of a picture that browsers named, because it has no file. */
function unnamedEnding({ name, type }: File): string | undefined {
  return type.startsWith("image/")
    ? /^image(\.\w+)$/.exec(name)?.[1]
    : undefined;
}

/**
 * Whether the files of a paste are only a picture of the text beside them, as
 * a copy from a document gives it. A copy of files can carry their names as
 * its text, so more than one file, or the file's own name, is no such text.
 */
function pictureOfText(files: readonly File[], text: string): boolean {
  const [file] = files;
  return (
    files.length === 1 &&
    file !== undefined &&
    unnamedEnding(file) !== undefined &&
    text !== "" &&
    text !== file.name
  );
}

/** The files that a paste attaches, or none when it goes into the field. */
export function pastedDraftFiles(
  clipboard: DataTransfer | null,
  names: readonly string[],
): File[] {
  if (clipboard === null) return [];
  const text = clipboard.getData("text/plain");
  const taken = [...names];
  const pasted = [...clipboard.files];
  const files = (pictureOfText(pasted, text) ? [] : pasted).map((file) => {
    const ending = unnamedEnding(file);
    const name =
      ending === undefined
        ? file.name
        : numbered("Pasted image", taken) + ending;
    taken.push(name);
    return ending === undefined
      ? file
      : new File([file], name, { type: file.type });
  });
  if (files.length > 0 || !isLong(text)) return files;
  const name = numbered("Pasted text", taken) + ".txt";
  return [new File([text], name, { type: "text/plain" })];
}
