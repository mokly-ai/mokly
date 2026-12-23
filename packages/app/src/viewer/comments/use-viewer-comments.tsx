import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import type {
  DetailSource,
  MarkerState,
  PickEnd,
  StageViewEvent,
  ViewerHostTab,
  ViewerMarker,
} from "@mokly/viewer";

import type {
  Project,
  Publication,
  PullRequest,
  Session,
} from "../../api/types";
import { CommentGlyph } from "../../components/comment-icons";
import { pathEntry } from "../../data/thread-entry";
import { useThreadWatch } from "../../data/use-thread-watch";
import { MountSignal, useStartOpen } from "../agent/start-open";
import type { ViewerSelection } from "../host";
import type { PanelOwner } from "../panel-owner";

import { commentsAccess, probeAnswer } from "./access";
import { threadHref, useThreadAddress } from "./address";
import { useCommands } from "./commands";
import { CommentsContent } from "./content";
import { commentCopy } from "./copy";
import { useDiscardQuestion } from "./discard";
import type { DraftGuard } from "./discard";
import { useDrafts, useNow } from "./drafts";
import { screenAnchor, threadHome } from "./entries";
import type { CommentEntries } from "./entries";
import type { ThreadFilter } from "./list";
import { apiCalls, newThreadParts } from "./new-thread";
import { commentPerson } from "./parts";
import { PickPrompt, useCommentPick } from "./pick";
import { commentMarkers } from "./pins";
import { originalHref, placeNote } from "./place-note";
import { useCommentStage } from "./use-comment-stage";
import { useOpenThread } from "./use-open-thread";

/** The Comments tab's name in the right panel's strip. */
export const commentsTabId = "comments";

/** What the viewer screen passes on of the comments. */
export interface ViewerComments {
  /** The Comments tab, for a reader who sees comments. */
  hostTab: ViewerHostTab | undefined;
  /** Whether the Comments tab is the right panel's current tab. */
  current: boolean;
  /** The tab that the address's thread names to the package for one render. */
  named: string | undefined;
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
  session: Session;
  project: Project;
  /** The publication that the stage shows, which is not live screens. */
  publication: Publication | undefined;
  agentStage: boolean;
  /** The pull request of the shown publication, from `listPullRequests`. */
  pullRequest: PullRequest | undefined;
  /** What the stage shows: its screen, view and scheme. */
  selection: ViewerSelection;
  /** The catalogue's entries, by their path. */
  entries: CommentEntries;
  /** The shown publication's entry details, for the picked instance. */
  detail: DetailSource | undefined;
  /** Whether the bar draws its compact composition, as on a phone. */
  compact: boolean;
  pathname: string;
  search: string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  panel: PanelOwner;
  /** The guard of the changes of the screen and of the publication. */
  guard: DraftGuard;
}): ViewerComments {
  const { session, project, publication, selection, panel, entries } = input;
  const { screen } = selection;
  const entry = screen === undefined ? undefined : entries.get(screen);
  const [probe, setProbe] = useState<{ project: string; member: boolean }>();
  const answered =
    probe?.project !== project.id
      ? undefined
      : probe.member
        ? ("member" as const)
        : ("none" as const);
  const access = commentsAccess({ ...input, probe: answered });
  const current = panel.tab === commentsTabId;
  const address = useThreadAddress(input.pathname);
  const following =
    access === "probing" ||
    (access === "shown" && (current || address.thread !== undefined));
  const branch = publication?.branch ?? undefined;
  const watch = useThreadWatch(
    following &&
      publication !== undefined &&
      branch !== undefined &&
      screen !== undefined
      ? {
          projectId: project.id,
          publicationId: publication.id,
          branch,
          entry: entry?.threads ?? pathEntry(screen),
        }
      : undefined,
  );
  const said = probeAnswer(watch.state);
  useEffect(() => {
    if (said !== undefined && access === "probing")
      setProbe({ project: project.id, member: said === "member" });
  }, [said, access, project.id]);

  const shown = access === "shown";
  const thread = useOpenThread({
    address,
    shown,
    list: shown ? watch.state : undefined,
    branch,
    screen,
    home: ({ anchor }) => threadHome(entries, anchor, screen),
    selectScreen: input.selectScreen,
    refresh: watch.refresh,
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

  const scope = [session.user.id, publication?.id, screen].join("\n");
  const drafts = useDrafts(scope);
  const commands = useCommands(scope);
  const titles = useMemo(
    () => new Map([...entries].map(([path, { title }]) => [path, title])),
    [entries],
  );
  const pick = useCommentPick({
    handle: panel.handle,
    publicationId: publication?.id,
    detail: input.detail,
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
  const closed = input.pullRequest?.state;
  const readOnly = closed === "merged" || closed === "closed" ? closed : null;
  const reader = commentPerson(session.user.id, session.user.name);

  const markers =
    shown && current && watch.state?.status === "ready"
      ? commentMarkers({
          threads: watch.state.value,
          filter,
          places: stage.place,
          selected: thread?.id,
          onOpen: address.open,
          draft:
            pick.anchor === undefined || thread !== undefined
              ? undefined
              : { anchor: pick.anchor, reader },
        })
      : [];

  const hostTab: ViewerHostTab | undefined = shown
    ? {
        id: commentsTabId,
        label: commentCopy.title,
        icon: <CommentGlyph name="comment" size={16} />,
        content: (
          <MountSignal onMounted={mounted}>
            <CommentsContent
              projectId={project.id}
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
                        thread,
                        place: stage.place(thread),
                        original: originalHref(project, thread),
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
              canComment={publication?.canComment === true}
              newThread={newThreadParts({
                pick,
                pickable: entry?.pickable === true,
                screenTitle: entry?.title ?? screen ?? "",
                screenAnchor: () =>
                  screenAnchor(
                    publication?.id ?? "",
                    screen ?? "",
                    selection,
                    entry?.views ?? [],
                  ),
              })}
              calls={apiCalls}
              above={question.above}
            />
          </MountSignal>
        ),
      }
    : undefined;

  return {
    hostTab,
    current: current && hostTab !== undefined,
    named: opening.named ?? question.named,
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
