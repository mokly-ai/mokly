import { useToast } from "@firna/ui/toast";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ApiError } from "../../api/errors";
import { formError, nonRetryable } from "../../api/form-error";
import { sendFeedback } from "../../data/feedback";
import { removeQueryKeys } from "../../navigation/query";
import { useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { feedbackCopy } from "./feedback-copy";
import {
  addedFile,
  base64Of,
  judged,
  nextToRead,
  readFile,
  roomed,
} from "./feedback-files";
import type { FeedbackFile, JudgedFile } from "./feedback-files";

/** The most characters of a message, as the API counts them. */
const messageCharacters = 10_000;
/** The most characters of a page address that the API takes. */
const pageCharacters = 2_048;

const panelKeys: ReadonlySet<string> = new Set(["panel"]);

/** The page beneath the dialog: its path and its query without the dialog. */
export function feedbackPage(location: {
  pathname: string;
  search: string;
}): string {
  const query = removeQueryKeys(location.search, panelKeys);
  const page =
    query === "" ? location.pathname : `${location.pathname}?${query}`;
  return page.slice(0, pageCharacters);
}

/** A wait in the largest unit that fits, rounded up, such as `5 hours`. */
export function waitWords(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60
    ? feedbackCopy.minutes(minutes)
    : feedbackCopy.hours(Math.ceil(minutes / 60));
}

/** The cause that stands over the field after a refused send. */
export function feedbackCause(error: ApiError): string {
  return error.reason === "rate-limited" &&
    error.retryAfterSeconds !== undefined
    ? feedbackCopy.limit(waitWords(error.retryAfterSeconds))
    : formError(error, {}).message;
}

/** Whether the same message could go through on another try. */
export function canRetry(error: ApiError): boolean {
  return error.reason !== "unrecognized" && !nonRetryable.has(error.reason);
}

/** What the dialog holds, and what its controls do. */
export interface FeedbackState {
  message: string;
  setMessage: (next: string) => void;
  files: readonly JudgedFile[];
  attach: (files: readonly File[]) => void;
  remove: (key: string) => void;
  /** Whether the message holds more characters than the API takes. */
  tooLong: boolean;
  /** Whether Send has nothing that it can send now. */
  refused: boolean;
  write: Write;
  send: () => void;
  /** Close the dialog, after which a running send says its end in a toast. */
  close: () => void;
}

/**
 * The state of the Send feedback dialog. A reader can close it while the send
 * runs, so its end is said in a toast, and it closes nothing then. The dialog
 * stays mounted for a moment after `onClose`, until the browser has gone back
 * in its history, so the close itself counts as its end.
 */
export function useFeedback(onClose: () => void): FeedbackState {
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<readonly FeedbackFile[]>([]);
  const nextKey = useRef(0);
  const shown = useRef(false);
  const { toast } = useToast();
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  const close = () => {
    shown.current = false;
    onClose();
  };

  const attach = useCallback((added: readonly File[]) => {
    if (added.length === 0) return;
    const next = added.map((file) => {
      nextKey.current += 1;
      return addedFile(`file-${nextKey.current}`, file);
    });
    setFiles((held) => [...held, ...next]);
  }, []);
  const remove = useCallback(
    (key: string) =>
      setFiles((held) => roomed(held.filter((file) => file.key !== key))),
    [],
  );

  const judgedFiles = judged(files);
  // One read runs at a time, and each file keeps the place it was given.
  const next = nextToRead(judgedFiles);
  useEffect(() => {
    if (next === undefined) return;
    const stop = new AbortController();
    void readFile(next, stop.signal).then((read) => {
      if (!stop.signal.aborted)
        setFiles((held) => held.map((file) => (file === next ? read : file)));
    });
    return () => stop.abort();
  }, [next]);

  const text = message.trim();
  const tooLong = [...text].length > messageCharacters;
  const sendable =
    text !== "" &&
    !tooLong &&
    next === undefined &&
    judgedFiles.every(({ cause }) => cause === undefined);
  // The cause of a refused send stands while the message does: a file that the
  // dialog still reads holds Send, but it ends no wait of the daily limit.
  const write = useWrite(() => {
    toast({ title: feedbackCopy.sent, tone: "success", variant: "solid" });
    if (shown.current) close();
  }, text !== "");
  const send = () =>
    void write.run(async () => {
      try {
        await sendFeedback({
          message: text,
          page: feedbackPage(window.location),
          attachments: files.map(({ name, data = "" }) => ({
            name,
            content: base64Of(data),
          })),
        });
      } catch (caught) {
        if (!shown.current)
          toast({ title: feedbackCopy.notSent, tone: "error" });
        throw caught;
      }
    });
  return {
    message,
    setMessage,
    files: judgedFiles,
    attach,
    remove,
    tooLong,
    refused: !sendable,
    write,
    send,
    close,
  };
}
