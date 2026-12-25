import { feedbackCopy } from "./feedback-copy";

/**
 * The files of a feedback message: which ones the dialog takes, how it reads
 * them and what refuses one. `feedback.md` gives the rules, and the API
 * checks them again.
 */

/** The most bytes that the files of one message hold together. */
export const totalBytes = 7_000_000;
/** The most files that one message carries. */
export const totalFiles = 20;

const pictures = ["png", "jpg", "jpeg", "gif", "webp"] as const;
const texts = ["txt", "md"] as const;
const extensions = [...pictures, ...texts, "zip"] as const;

type Extension = (typeof extensions)[number];

/** What the device's file picker offers. */
export const accepted = extensions.map((extension) => `.${extension}`).join();

/** The kind of a file, which decides its glyph where it has no thumbnail. */
export type FileKind = "picture" | "text" | "file";

/** One file that the reader attached. */
export interface FeedbackFile {
  key: string;
  name: string;
  bytes: number;
  kind: FileKind;
  source: File;
  /** The cause that refuses the file for what it is. */
  cause?: string;
  /** The file as a `data:` address, once the dialog read and took it. */
  data?: string;
}

/** One file beside the cause that refuses it now, if one does. */
export interface JudgedFile {
  file: FeedbackFile;
  cause: string | undefined;
}

function extensionOf(name: string): Extension | undefined {
  const dot = name.lastIndexOf(".");
  const ending = dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
  return extensions.find((extension) => extension === ending);
}

function kindOf(extension: Extension | undefined): FileKind {
  if (pictures.some((picture) => picture === extension)) return "picture";
  return texts.some((text) => text === extension) ? "text" : "file";
}

/** Whether the bytes start with `signature`, whose holes match any byte. */
function starts(
  bytes: Uint8Array,
  signature: readonly (number | undefined)[],
): boolean {
  return signature.every(
    (byte, index) => byte === undefined || bytes[index] === byte,
  );
}

const hole = undefined;
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const jpeg = [0xff, 0xd8, 0xff];
const gifs = [
  [0x47, 0x49, 0x46, 0x38, 0x37, 0x61],
  [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
];
const webp = [
  ...[0x52, 0x49, 0x46, 0x46],
  ...[hole, hole, hole, hole],
  ...[0x57, 0x45, 0x42, 0x50],
];
const zips = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
];
/** The byte order marks of UTF-16, whose text can hold a NUL byte. */
const wideText = [
  [0xff, 0xfe],
  [0xfe, 0xff],
];

/** Whether the bytes start as a PNG, JPEG, GIF or WebP file does. */
export function isPicture(bytes: Uint8Array): boolean {
  return [png, jpeg, ...gifs, webp].some((one) => starts(bytes, one));
}

/**
 * Whether the bytes are what the name says: a picture of one of the four
 * types, whichever of them the name gives, a zip archive, or text, which
 * holds no NUL byte outside UTF-16.
 */
function holds(kind: FileKind, bytes: Uint8Array): boolean {
  switch (kind) {
    case "picture":
      return isPicture(bytes);
    case "file":
      return zips.some((one) => starts(bytes, one));
    case "text":
      return wideText.some((one) => starts(bytes, one)) || !bytes.includes(0);
  }
}

function dataAddress(file: File, stop?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(reader.error);
    stop?.addEventListener("abort", () => reader.abort());
    reader.readAsDataURL(file);
  });
}

/** The base64 of a `data:` address. */
export function base64Of(data: string): string {
  return data.slice(data.indexOf(",") + 1);
}

function bytesOf(data: string): Uint8Array {
  return Uint8Array.from(atob(base64Of(data)), (byte) => byte.charCodeAt(0));
}

/** The file as the reader attached it, judged by its name and its size alone. */
export function addedFile(key: string, source: File): FeedbackFile {
  const extension = extensionOf(source.name);
  const { name, size: bytes } = source;
  const added = { key, name, bytes, kind: kindOf(extension), source };
  if (extension === undefined)
    return { ...added, cause: feedbackCopy.wrongType };
  if (bytes === 0) return { ...added, cause: feedbackCopy.empty };
  if (bytes > totalBytes) return { ...added, cause: feedbackCopy.tooLarge };
  return added;
}

/**
 * The file with its bytes, or with the cause that they refuse it for. `stop`
 * ends the read of a file that the dialog no longer wants.
 */
export async function readFile(
  file: FeedbackFile,
  stop?: AbortSignal,
): Promise<FeedbackFile> {
  let data: string;
  try {
    data = await dataAddress(file.source, stop);
  } catch {
    // A folder with a file's ending, or a file that went away.
    return { ...file, cause: feedbackCopy.unreadable };
  }
  return holds(file.kind, bytesOf(data))
    ? { ...file, data }
    : { ...file, cause: feedbackCopy.wrongType };
}

/**
 * Each file beside the cause that refuses it now. The files count towards the
 * total and the number of files in their order, so the removal of one can
 * make room for a later one. A refused file takes no room.
 */
export function judged(files: readonly FeedbackFile[]): JudgedFile[] {
  let bytes = 0;
  let count = 0;
  return files.map((file) => {
    if (file.cause !== undefined) return { file, cause: file.cause };
    if (count >= totalFiles) return { file, cause: feedbackCopy.tooMany };
    if (bytes + file.bytes > totalBytes)
      return { file, cause: feedbackCopy.tooLarge };
    bytes += file.bytes;
    count += 1;
    return { file, cause: undefined };
  });
}

/**
 * The files without the bytes of each one that has no room now. A removal can
 * make room for an earlier file, which then takes the room of a later one.
 */
export function roomed(files: readonly FeedbackFile[]): FeedbackFile[] {
  return judged(files).map(({ file, cause }) => {
    if (cause === undefined || file.data === undefined) return file;
    const { data: _data, ...unread } = file;
    return unread;
  });
}

/**
 * The files of a paste, or none when the paste holds text: a copy from a
 * document carries a picture of the text beside it. A pasted screenshot,
 * which browsers name `image.png`, becomes `Pasted image.png`, and the next
 * ones `Pasted image 2.png` and so on.
 */
export function pastedFiles(
  clipboard: DataTransfer | null,
  names: readonly string[],
): File[] {
  if (clipboard === null || clipboard.types.includes("text/plain")) return [];
  const taken = [...names];
  return [...clipboard.files].map((file) => {
    if (!/^image\.\w+$/.test(file.name)) return file;
    if (kindOf(extensionOf(file.name)) !== "picture") return file;
    const ending = file.name.slice("image".length);
    let name = `Pasted image${ending}`;
    for (let next = 2; taken.includes(name); next += 1)
      name = `Pasted image ${next}${ending}`;
    taken.push(name);
    return new File([file], name, { type: file.type });
  });
}

/** A file's size in words, at 1,000 bytes to the KB, such as `184 KB`. */
export function sizeWords(bytes: number): string {
  if (bytes >= 999_500) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`;
  return bytes === 1 ? "1 byte" : `${bytes} bytes`;
}

/**
 * The file that the dialog reads next: the first one that it can still send
 * and has not read. A file that has no room is never read, so the dialog
 * holds at most one message of bytes, however many files the reader picks.
 */
export function nextToRead(
  files: readonly JudgedFile[],
): FeedbackFile | undefined {
  return files.find(
    ({ file, cause }) => cause === undefined && file.data === undefined,
  )?.file;
}
