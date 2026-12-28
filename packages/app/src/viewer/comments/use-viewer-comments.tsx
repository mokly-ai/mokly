import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import type {
  MarkerState,
  PickEnd,
  StageViewEvent,
  ViewerHostTab,
  ViewerMarker,
  ViewerSourceSnapshot,
} from "@mokly/viewer";

import type { Project, PullRequest, Session } from "../../api/types";
import { CommentGlyph } from "../../components/comment-icons";
import { MountSignal, useStartOpen } from "../agent/start-open";
import type { ViewerSelection } from "../host";
import type { PanelOwner } from "../panel-owner";
import type { ShownCommit } from "../shown-commit";

import { threadHref } from "./address";
import { useCommands } from "./commands";
import { CommentsContent } from "./content";
import { commentCopy } from "./copy";
import { useDiscardQuestion } from "./discard";
import type { DraftGuard } from "./discard";
import { commentDraftScope } from "./draft-scope";
import { useDrafts, useNow } from "./drafts";
import { noCommentEntries, screenAnchor, shownView } from "./entries";
import type { CommentEntriesRead } from "./entries";
import type { ThreadFilter } from "./list";
import { apiCalls, newThreadParts } from "./new-thread";
import { commentPerson } from "./parts";
import { PickPrompt, useCommentPick } from "./pick";
import { commentMarkers } from "./pins";
import { originalHref, placeNote } from "./place-note";
import { commentsTabId } from "./tab-id";
import { useCommentStage } from "./use-comment-stage";
import { useCommentPullState, useCommentsReads } from "./use-comments-reads";

/** What the viewer screen passes on of the comments. */
export interface ViewerComments {
  /** The Comments tab, for a reader who sees comments. */
  hostTab: ViewerHostTab | undefined;
  /** Make the Comments tab current, for a reader who has it, as its `c` key does. */
  showTab: (() => void) | undefined;
  /** Whether the Comments tab is the right panel's current tab. */
  current: boolean;
  /** The tab that the address's thread names to the package for one render. */
  named: string | undefined;
  /** The ID of the open thread, which Share adds to its link. */
  thread: string | undefined;
  /** The pins, while the Comments tab is current. */
  markers: readonly ViewerMarker[];
  onMarkerChange: (states: readonly MarkerState[]) => void;
  onPickStart: () => void;
  onPickEnd: (event: PickEnd) => void;
  onStageView: (event: StageViewEvent) => void;
  /** The prompt of a running pick, in the publication pill's place. */
  pickPrompt: ReactNode;
}

/**
 * The comments of the viewer, as `screen-comments-viewer.md` gives them: the
 * access rule, the one watch of the shown screen's threads while the app
 * shows comments, the open thread of the address, the pins and the pick of a
 * part, and the Comments tab in the right panel, after Changes and before
 * Agent.
 */
export function useViewerComments(input: {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  /** The reference of the address and the commit of the shown screens. */
  shown: ShownCommit | null | undefined;
  /** The pull request that the address names, from `listPullRequests`. */
  pullRequest: PullRequest | undefined;
  /** What the stage shows: its screen, view and scheme. */
  selection: ViewerSelection;
  /** The catalogue's entries, by their path. */
  entries: CommentEntriesRead;
  /** The shown screens' entry details, for the picked instance. */
  detail: ViewerSourceSnapshot["readDetail"] | undefined;
  ownsDetail?: () => boolean;
  /** Whether the bar draws its compact composition, as on a phone. */
  compact: boolean;
  pathname: string;
  search: string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  panel: PanelOwner;
  /** The guard of the changes of the screen and of the commit. */
  guard: DraftGuard;
}): ViewerComments {
  const { session, project, selection, panel } = input;
  const entries =
    input.entries.status === "ready" ? input.entries.entries : noCommentEntries;
  const { screen } = selection;
  const entry = screen === undefined ? undefined : entries.get(screen);
  const current = panel.tab === commentsTabId;
  const {
    shown,
    address,
    watch,
    thread,
    scope: threadScope,
  } = useCommentsReads({
    ...input,
    screen,
    current,
  });
  const opening = useStartOpen({
    tab: commentsTabId,
    branch: address.thread,
    panel,
  });
  const { request } = opening;
  useEffect(() => {
    if (shown && address.thread !== undefined) request(address.thread);
  }, [shown, address.thread, request]);

  const commit = input.shown?.commit ?? undefined;
  const scope = commentDraftScope(
    session?.user.id,
    threadScope,
    commit,
    screen,
  );
  const drafts = useDrafts(scope, input.guard.cancelPending);
  const commands = useCommands(scope);
  const titles = useMemo(
    () => new Map([...entries].map(([path, { title }]) => [path, title])),
    [entries],
  );
  const pick = useCommentPick({
    handle: panel.handle,
    commit,
    detail: input.detail,
    ownsDetail: input.ownsDetail,
    titles,
    scope,
  });
  const stage = useCommentStage({ handle: panel.handle, open: thread });

  const question = useDiscardQuestion({
    shown,
    guard: input.guard,
    drafts,
    panel,
    clearPick: pick.clear,
  });
  const { onContentMounted } = opening;
  const askerMounted = question.onContentMounted;
  const mounted = useCallback(
    (shown: boolean) => {
      onContentMounted(shown);
      askerMounted(shown);
    },
    [onContentMounted, askerMounted],
  );
  const [filter, setFilter] = useState<ThreadFilter>("open");
  const now = useNow();
  const row = useMemo(
    () => ({
      href: (id: string) => threadHref(input.pathname, input.search, id),
      open: address.open,
    }),
    [input.pathname, input.search, address.open],
  );
  const pullState = useCommentPullState({
    project,
    reference: threadScope?.reference,
    pullRequest: input.pullRequest,
    shown,
  });
  const readOnly =
    pullState === "merged" || pullState === "closed" ? pullState : null;
  const reader = session && commentPerson(session.user.id, session.user.name);

  const markers =
    shown && current && watch.state?.status === "ready"
      ? commentMarkers({
          threads: watch.state.value,
          filter,
          places: stage.place,
          selected: thread?.id,
          onOpen: address.open,
          draft:
            reader === undefined ||
            pick.anchor === undefined ||
            thread !== undefined
              ? undefined
              : { anchor: pick.anchor, reader },
        })
      : [];

  const hostTab: ViewerHostTab | undefined =
    shown && threadScope !== undefined && commit !== undefined
      ? {
          id: commentsTabId,
          label: commentCopy.title,
          icon: <CommentGlyph name="comment" size={16} />,
          content: (
            <MountSignal onMounted={mounted}>
              <CommentsContent
                projectId={threadScope.projectId}
                reference={threadScope.reference}
                list={watch.state ?? { status: "loading" }}
                watch={watch}
                filter={filter}
                onFilter={setFilter}
                open={
                  thread === undefined
                    ? undefined
                    : {
                        thread,
                        onBack: address.toList,
                        note: placeNote({
                          place: stage.place(thread),
                          onViewOriginal: () =>
                            input.guard.follow(originalHref(project, thread)),
                          onShowView: () => stage.showView(thread),
                        }),
                      }
                }
                places={stage.place}
                row={row}
                retry={watch.refresh}
                now={now}
                drafts={drafts}
                commands={commands}
                readOnly={readOnly}
                canComment={
                  project.canComment &&
                  (threadScope.reference.kind === "branch" ||
                    pullState === "open")
                }
                newThread={newThreadParts({
                  pick,
                  pickable: entry?.pickable === true,
                  screenTitle: entry?.title ?? screen ?? "",
                  screenAnchor: () =>
                    screenAnchor(
                      commit,
                      screen ?? "",
                      shownView(selection, stage.view(), entry),
                      entry?.views ?? [],
                    ),
                })}
                calls={apiCalls}
                asked={question.asked}
              />
            </MountSignal>
          ),
        }
      : undefined;

  return {
    hostTab,
    showTab: hostTab === undefined ? undefined : opening.show,
    current: current && hostTab !== undefined,
    named: opening.named ?? question.named,
    thread: thread?.id,
    markers,
    onMarkerChange: stage.onMarkerChange,
    onPickStart: pick.onPickStart,
    onPickEnd: pick.onPickEnd,
    onStageView: stage.onStageView,
    pickPrompt: pick.picking ? (
      <PickPrompt compact={input.compact} onCancel={pick.cancel} />
    ) : undefined,
  };
}
