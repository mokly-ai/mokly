import { useCallback, useRef, useState } from "react";

import type {
  DetailSource,
  ElementRef,
  MoklyViewerHandle,
  PickEnd,
} from "@mokly/viewer";

import { Action } from "../../components/action";
import { CommentGlyph } from "../../components/comment-icons";
import type { ThreadAnchor } from "../../data/comments";
import { decodedDetail } from "../catalogue-source.web";

import { commentCopy } from "./copy";
import { scopedStore } from "./scoped-store";

/** What "Comment on" offers after a pick: the screen and the picked parts. */
export type PickChoice = "screen" | "instance" | "element";

/** The parts of a pick: the element, and the instance that holds it. */
export interface PickedParts {
  element: ThreadAnchor;
  instance?: ThreadAnchor;
}

/** The anchor of a picked element in the shown publication. */
export function elementAnchor(
  publicationId: string,
  element: ElementRef,
): ThreadAnchor {
  return {
    publicationId,
    screenPath: element.screenPath,
    ...(element.stepIndex === undefined
      ? {}
      : { stepIndex: element.stepIndex }),
    viewport: element.viewport,
    colorScheme: element.colorScheme,
    part: {
      kind: "element",
      owner: element.owner,
      path: [...element.path],
      tag: element.tag,
      id: element.id,
      className: element.className,
      text: element.text,
    },
  };
}

/**
 * The instance record of `key` in an entry's decoded detail: the usage of
 * its views names each instance's key, ID and component.
 */
function findInstance(
  value: unknown,
  key: string,
): { id: string; componentId: string } | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findInstance(item, key);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (
    record.key === key &&
    typeof record.id === "string" &&
    typeof record.componentId === "string"
  )
    return { id: record.id, componentId: record.componentId };
  for (const item of Object.values(record)) {
    const found = findInstance(item, key);
    if (found) return found;
  }
  return undefined;
}

/**
 * The instance part that holds a picked element, named by its component's
 * title and its instance ID from the entry's detail, or nothing when the
 * detail does not name it.
 */
export async function instancePart(
  element: ThreadAnchor,
  detail: DetailSource,
  titles: ReadonlyMap<string, string>,
): Promise<ThreadAnchor | undefined> {
  const { part } = element;
  if (part.kind !== "element" || part.owner?.kind !== "instance")
    return undefined;
  const { key } = part.owner;
  const file = await detail(element.screenPath);
  if (typeof file === "string" || file instanceof URL) return undefined;
  const found = findInstance(await decodedDetail(file), key);
  const title = found && titles.get(found.componentId);
  if (found === undefined || title === undefined) return undefined;
  return {
    ...element,
    part: { kind: "instance", key, title, instanceId: found.id },
  };
}

/** One pick: its parts, and the choice of "Comment on" among them. */
interface PickRecord {
  parts: PickedParts;
  /** The read of the instance runs, whose answer gives the first choice. */
  pending: boolean;
  /** The choice, or nothing until the reader or the read makes one. */
  choice: PickChoice | undefined;
}

/** The pick of the shown screen, which outlives the viewer as its draft does. */
const usePickRecord = scopedStore<PickRecord | undefined>(undefined);

/** The pick of a part for a new thread, and the part that it chose. */
export interface CommentPick {
  picking: boolean;
  start: () => void;
  cancel: () => void;
  onPickStart: () => void;
  onPickEnd: (event: PickEnd) => void;
  picked: PickedParts | undefined;
  choice: PickChoice;
  /** Whether the part that the pick selects first is not known yet. */
  pending: boolean;
  choose: (next: PickChoice) => void;
  /** The anchor that the choice names, or nothing for the screen. */
  anchor: ThreadAnchor | undefined;
  clear: () => void;
}

/**
 * The pick of a part: Pick a part starts `startPick("element")` and, in the
 * compact layout, closes the panel's sheet, so the stage shows. The end of
 * the pick, or Cancel, opens the sheet again with the draft. A pick inside
 * an instance offers the screen, the instance and the element, with the
 * instance chosen; any other offers the screen and the element. The choice, the
 * parts and their read are one record, so the late answer of an earlier pick
 * changes nothing.
 */
export function useCommentPick(input: {
  handle: () => MoklyViewerHandle | null;
  publicationId: string | undefined;
  detail: DetailSource | undefined;
  titles: ReadonlyMap<string, string>;
  /** The screen and the publication, whose change drops the pick. */
  scope: string;
}): CommentPick {
  const { handle, publicationId, detail, titles } = input;
  const [picking, setPicking] = useState(false);
  const { value: record, change } = usePickRecord(input.scope);
  const own = useRef(false);
  const clear = useCallback(() => change(() => undefined), [change]);
  const choose = useCallback(
    (choice: PickChoice) =>
      change((current) => current && { ...current, choice }),
    [change],
  );

  const start = useCallback(() => {
    const viewer = handle();
    if (viewer === null) return;
    own.current = true;
    setPicking(true);
    viewer.hidePanel();
    viewer.startPick("element").catch(() => {
      own.current = false;
      setPicking(false);
      handle()?.showPanel();
    });
  }, [handle]);
  const cancel = useCallback(() => handle()?.cancelPick(), [handle]);
  const onPickStart = useCallback(() => {
    if (own.current) setPicking(true);
  }, []);
  const onPickEnd = useCallback(
    (event: PickEnd) => {
      if (!own.current) return;
      own.current = false;
      setPicking(false);
      handle()?.showPanel();
      if (!("element" in event) || publicationId === undefined) return;
      const element = elementAnchor(publicationId, event.element);
      const parts: PickedParts = { element };
      const pending = detail !== undefined;
      change(() => ({ parts, pending, choice: undefined }));
      if (detail === undefined) return;
      const settle = (instance: ThreadAnchor | undefined) =>
        change((current) =>
          current?.parts === parts
            ? {
                ...current,
                pending: false,
                parts: instance === undefined ? parts : { element, instance },
              }
            : current,
        );
      void instancePart(element, detail, titles).then(settle, () =>
        settle(undefined),
      );
    },
    [handle, publicationId, detail, titles, change],
  );
  const picked = record?.parts;
  const choice =
    record?.choice ?? (picked?.instance === undefined ? "element" : "instance");
  const anchor =
    picked === undefined || choice === "screen" ? undefined : picked[choice];
  return {
    picking,
    start,
    cancel,
    onPickStart,
    onPickEnd,
    picked,
    choice,
    pending: record?.pending === true && record.choice === undefined,
    choose,
    anchor,
    clear,
  };
}

/**
 * The prompt of a running pick, in the bar's centre slot, where the
 * publication pill stands at rest: the pointer, what to do, and Cancel,
 * which ends the pick.
 */
export function PickPrompt({
  compact,
  onCancel,
}: {
  compact: boolean;
  onCancel: () => void;
}) {
  return (
    <span className="fo-comments-pick">
      <CommentGlyph name="pick" size={14} />
      <span className="fo-comments-pick-text" role="status">
        {commentCopy.pickPrompt[compact ? "mobile" : "desktop"]}
      </span>
      <Action
        label={commentCopy.cancel}
        tone="quiet"
        size="sm"
        singleLine
        onPress={onCancel}
      />
    </span>
  );
}
