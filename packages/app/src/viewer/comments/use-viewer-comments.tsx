import { useEffect, useMemo, useState } from "react";

import type { ViewerHostTab } from "@mokly/viewer";

import type {
  Project,
  Publication,
  PullRequest,
  Session,
} from "../../api/types";
import { CommentGlyph } from "../../components/comment-icons";
import { useThreadWatch } from "../../data/use-thread-watch";
import { MountSignal, useStartOpen } from "../agent/start-open";
import type { PanelOwner } from "../panel-owner";

import { commentsAccess, probeAnswer } from "./access";
import { threadHref, useThreadAddress } from "./address";
import { commentCopy } from "./copy";
import type { ThreadFilter } from "./list";
import { threadPlace } from "./parts";
import { CommentsTab } from "./tab";
import { ReadOnlyLine } from "./thread";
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
}

/** The time that the ages count from, a minute at a time. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The comments of the viewer, as `screen-comments-viewer.md` gives them: the
 * access rule, the one watch of the shown screen's threads while the app
 * shows comments, the open thread of the address, and the Comments tab in the
 * right panel, after Changes and before Agent.
 */
export function useViewerComments(input: {
  session: Session;
  project: Project;
  /** The publication that the stage shows, which is not live screens. */
  publication: Publication | undefined;
  agentStage: boolean;
  /** The pull request of the shown publication, from `listPullRequests`. */
  pullRequest: PullRequest | undefined;
  /** The screen that the stage shows. */
  screen: string | undefined;
  pathname: string;
  search: string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  panel: PanelOwner;
}): ViewerComments {
  const { project, publication, screen, panel } = input;
  const [probe, setProbe] = useState<{ project: string; member: boolean }>();
  const answered =
    probe?.project === project.id
      ? probe.member
        ? ("member" as const)
        : ("none" as const)
      : undefined;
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
          screenPath: screen,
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
    list: shown ? watch.state : undefined,
    branch,
    screen,
    selectScreen: input.selectScreen,
    put: watch.put,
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
  const readOnly =
    thread?.readOnly ??
    (closed === "merged" || closed === "closed" ? closed : null);

  const hostTab: ViewerHostTab | undefined = shown
    ? {
        id: commentsTabId,
        label: commentCopy.title,
        icon: <CommentGlyph name="comment" size={16} />,
        content: (
          <MountSignal onMounted={opening.onContentMounted}>
            <CommentsTab
              list={watch.state ?? { status: "loading" }}
              filter={filter}
              onFilter={setFilter}
              open={
                thread === undefined
                  ? undefined
                  : {
                      thread,
                      onBack: address.toList,
                      changes: {
                        changing: undefined,
                        editor: undefined,
                        onEdit: () => undefined,
                        onDelete: () => undefined,
                        readOnly: thread.readOnly !== null,
                      },
                    }
              }
              places={(item) => threadPlace(item, undefined)}
              row={row}
              retry={watch.refresh}
              foot={
                readOnly === null ? undefined : (
                  <ReadOnlyLine state={readOnly} />
                )
              }
              now={now}
            />
          </MountSignal>
        ),
      }
    : undefined;

  return {
    hostTab,
    current: current && hostTab !== undefined,
    named: opening.named,
  };
}
