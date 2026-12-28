import { useEffect, useMemo, useState } from "react";

import type { ApiError } from "../../api/errors";
import type { Comment } from "../../data/comments";

import { scopedStore } from "./scoped-store";

/** The edit of one comment, with the form of the comment that it changes. */
export interface EditDraft {
  text: string;
  /** The text and the version that the reader started from. */
  original: string;
  version: number;
  /**
   * Whether a Save found a newer version, which this edit then took as its
   * start. The field says so until the edit is saved or dropped.
   */
  conflict?: boolean;
}

/** A command that the server did not confirm yet. */
export interface SentCommand {
  intent: string;
  key: string;
  /** The first request, which each retry sends again. */
  work: (key: string) => Promise<unknown>;
  working: boolean;
  error: ApiError | undefined;
}

/** The drafts of the shown screen: one for each target, by its key. */
export interface Drafts {
  text: (target: string) => string;
  set: (target: string, text: string) => void;
  /** The edit of a comment, while the reader changes it. */
  edit: (commentId: string) => EditDraft | undefined;
  setEdit: (commentId: string, draft: EditDraft | undefined) => void;
  /** Whether a draft of the shown screen holds text that is not sent. */
  unsent: boolean;
  clear: () => void;
}

/** Whether an edit changed the text, also to no text. */
export function changedEdit(draft: EditDraft | undefined): boolean {
  return draft !== undefined && draft.text !== draft.original;
}

/** The start of an edit: the comment as the reader sees it. */
export function editOf({ body, version }: Comment): EditDraft {
  return { text: body, original: body, version };
}

/** The drafts of one screen, and the composers' commands that send them. */
export interface HeldDrafts {
  texts: Readonly<Record<string, string>>;
  edits: Readonly<Record<string, EditDraft | undefined>>;
  sent: Readonly<Record<string, SentCommand | undefined>>;
}

const none: HeldDrafts = { texts: {}, edits: {}, sent: {} };
export const useHeldDrafts = scopedStore(none);

/** The drafts of the screen that `scope` names. */
export function useDrafts(scope: string, onUnsent?: () => void): Drafts {
  const { value, change } = useHeldDrafts(scope);
  return useMemo(() => {
    const { texts, edits } = value;
    return {
      text: (target) => texts[target] ?? "",
      set: (target, text) =>
        change((now) => {
          if (text.trim()) onUnsent?.();
          return { ...now, texts: { ...now.texts, [target]: text } };
        }),
      edit: (commentId) => edits[commentId],
      setEdit: (commentId, draft) =>
        change((now) => {
          if (changedEdit(draft)) onUnsent?.();
          return { ...now, edits: { ...now.edits, [commentId]: draft } };
        }),
      unsent:
        Object.values(texts).some((text) => text.trim().length > 0) ||
        Object.values(edits).some(changedEdit),
      clear: () => change(() => none),
    };
  }, [value, change, onUnsent]);
}

/** The time that the ages count from, a minute at a time. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
