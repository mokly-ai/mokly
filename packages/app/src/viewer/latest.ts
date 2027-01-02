import { useCallback, useEffect, useRef, useState } from "react";

import type { Project } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { referencePath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { useHeadSandbox } from "./latest-head";
import type { HeadSandbox } from "./latest-head";
import {
  latestReads,
  readNewestCommit,
  readProjectCommit,
} from "./newest-commit";
import type { LatestReads, NewestCommit } from "./newest-commit";
import type { PressedOffer } from "./pressed-offer";
import { refOf } from "./resolution";
import { stageCommit } from "./stage-commit";

/**
 * How often the viewer asks whether this reference has a newer commit. It also
 * asks as the page opens, so a reader of an old link learns of a newer ready
 * commit at once. That first ask passes over a commit that is not ready: its
 * offer starts a view sandbox, which a short visit must not do, so the next
 * ask offers it. One minute is often enough that a reviewer watching a branch
 * sees the offer without refreshing, and rare enough that an open tab is not a
 * load on the API. The tab is asked only while it is visible, so a
 * backgrounded reader costs nothing at all.
 */
export const latestPollIntervalMs = 60_000;

function visible(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "visible";
}

/**
 * The newest commit of the reference the reader is inside, when the stage
 * does not show it. The reader is never moved: this only decides what the
 * chrome offers, because taking a reader off the commit they are studying
 * loses their place in it. The reference is passed as the two values that
 * identify it, so a caller rebuilding it on every render cannot restart the
 * poll on every render. `replace` drops the offer and asks at once, for a press
 * that found that the project shows another commit.
 */
export function useNewestCommit(input: {
  projectId: string;
  /** The shown screens that the offer compares, or nothing without screens. */
  screens?: ComparedScreens;
  branch?: string;
  pullRequest?: number;
  /** Whether a project address shows `branch`, so that it can choose another. */
  ofProject?: boolean;
  reads?: LatestReads;
}): { newest: NewestCommit | undefined; replace: () => void } {
  const [newest, setNewest] = useState<{
    key: string;
    commit: NewestCommit | undefined;
  }>();
  const { projectId, branch, pullRequest, ofProject } = input;
  const shown = input.screens?.commit;
  const polls = input.screens !== undefined;
  const asks = useRef<() => void>(undefined);
  const reads = input.reads ?? latestReads;
  const key = JSON.stringify([
    projectId,
    polls,
    shown,
    branch,
    pullRequest,
    ofProject,
  ]);

  useEffect(() => {
    const ref: PublicationRef | undefined =
      pullRequest !== undefined
        ? { kind: "pull-request", number: pullRequest }
        : branch !== undefined
          ? { kind: "branch", name: branch }
          : undefined;
    if (!polls || ref === undefined) return;
    const newestOf = () => {
      if (ofProject && branch !== undefined)
        return readProjectCommit(projectId, branch, shown, reads);
      return shown === undefined
        ? undefined
        : readNewestCommit(projectId, ref, shown, reads);
    };
    let live = true;
    let latest = 0;
    const askFor = (offers: (commit: NewestCommit) => boolean) => {
      if (!visible()) return;
      const read = ++latest;
      newestOf()
        ?.then((found) => {
          if (!live || read !== latest) return;
          setNewest({
            key,
            commit: found && offers(found) ? found : undefined,
          });
        })
        .catch(() => undefined);
    };
    const ask = () => askFor(() => true);
    const timer = setInterval(ask, latestPollIntervalMs);
    document.addEventListener("visibilitychange", ask);
    asks.current = ask;
    askFor((found) => found.readiness === "ready");
    return () => {
      live = false;
      asks.current = undefined;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [key, projectId, polls, shown, branch, pullRequest, ofProject, reads]);

  const replace = useCallback(() => {
    setNewest(undefined);
    asks.current?.();
  }, []);
  return { newest: newest?.key === key ? newest.commit : undefined, replace };
}

/**
 * What the bar and the phone's note offer of a newer commit: its short SHA
 * where it is known, its state, and View latest, which a commit that gets
 * ready does not offer yet.
 */
export interface LatestOffer {
  sha?: string;
  state: "waiting" | "ready" | "failed";
  open?: () => void;
}

/**
 * The screens that the offer compares with the head, by their commit. Those of
 * an agent branch have none here, because its stage offers its own commits.
 */
interface ComparedScreens {
  commit?: string;
}

/**
 * The screens on the stage that the offer compares: stored ones, those of a
 * pinned view sandbox, or at a project address those of an agent branch. A
 * visit without a pin and a stage with no screens offer nothing.
 */
function comparedScreens(
  entry: ViewerEntry,
  ofProject: boolean | undefined,
): ComparedScreens | undefined {
  const agent = entry.kind === "agent-branch";
  if (agent && !ofProject) return undefined;
  const stage = agent ? entry.stage : entry;
  switch (stage.kind) {
    case "live":
      return {};
    case "publication":
      if (stage.publication.state !== "ready") return undefined;
      break;
    case "view-sandbox":
      if (stage.commit === null) return undefined;
      break;
    default:
      return undefined;
  }
  if (agent) return {};
  const commit = stageCommit(entry, undefined);
  return commit === undefined ? undefined : { commit };
}

/** The press on the offer of `newest`, which a project address checks. */
function pressed(newest: NewestCommit, replace: () => void): PressedOffer {
  const { sha, branch } = newest;
  if (branch === undefined) return { sha };
  const kept = (stands: boolean) => {
    if (!stands) replace();
  };
  return { sha, project: { branch, kept } };
}

/** The offer of the newest commit and the view sandbox that gets it ready. */
export interface ViewLatest {
  offer?: LatestOffer;
  /** The head's view sandbox behind the stage, once it started. */
  head?: HeadSandbox;
}

/**
 * Offer the exact head, and keep the current stage until the reader opens it.
 * `ofProject` says that the address names the project alone: the offer then
 * follows the branch that the project shows now, and a press checks that the
 * project still shows it.
 */
export function useViewLatest(
  project: Pick<Project, "id" | "workspaceSlug" | "slug">,
  entry: ViewerEntry,
  address: Pick<ViewerAddress, "ref" | "commit" | "viewSandbox"> & {
    ofProject?: boolean;
  },
  actions: {
    follow: (href: string) => void;
    reload: (offer: PressedOffer) => void;
  },
  noticed: boolean,
): ViewLatest {
  const { ref: shownRef, commit } = address;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const shownOn = shownRef ?? (publication ? refOf(publication) : undefined);
  const { newest, replace } = useNewestCommit({
    projectId: project.id,
    screens: comparedScreens(entry, address.ofProject),
    branch: shownOn?.kind === "branch" ? shownOn.name : undefined,
    pullRequest: shownOn?.kind === "pull-request" ? shownOn.number : undefined,
    ofProject: address.ofProject,
  });
  const ref: PublicationRef | undefined =
    newest?.branch === undefined
      ? shownOn
      : { kind: "branch", name: newest.branch };
  const { outcome, head } = useHeadSandbox({
    projectId: project.id,
    reference: ref,
    sha: newest?.readiness === "prepare" ? newest.sha : undefined,
    noticed,
  });
  if (!newest || !ref) return {};
  const { workspaceSlug, slug } = project;
  const sha = newest.sha.slice(0, 7);
  const openCommit = () =>
    actions.follow(referencePath(workspaceSlug, slug, ref, newest.sha));
  if (newest.readiness === "ready") {
    const open = !newest.atAlias
      ? openCommit
      : commit === undefined
        ? () => actions.reload(pressed(newest, replace))
        : () => actions.follow(referencePath(workspaceSlug, slug, ref));
    return { offer: { sha, state: "ready", open } };
  }
  if (outcome === "stale") return {};
  if (outcome === "ready" || head?.ready)
    return { offer: { sha, state: "ready", open: openCommit }, head };
  if (outcome === "failed" || head?.stage.kind === "failed")
    return { offer: { sha, state: "failed", open: openCommit }, head };
  return { offer: { sha, state: "waiting" }, head };
}
