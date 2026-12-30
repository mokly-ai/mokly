import { useEffect } from "react";

import type { ViewerLiveStart } from "@mokly/viewer";

import type { Project, Publication } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { accessOpen, useCatalogueAccess } from "../../viewer/access";
import type { CatalogueAccess } from "../../viewer/access";
import { catalogueReadiness } from "../../viewer/catalogue-readiness";
import type { ShownScreens } from "../../viewer/cloud-machine";
import type { ViewerEntry } from "../../viewer/entry";
import type { HostedCatalogue } from "../../viewer/host";
import {
  liveScreenSandbox,
  liveScreensKey,
} from "../../viewer/live-screen-access";
import type { LiveScreens } from "../../viewer/live-screens";
import { shortSha } from "../../viewer/resolution";
import type { StageCatalogue } from "../../viewer/stage-view";
import { useCatalogueSource } from "../../viewer/use-catalogue-source";
import { useLiveScreenAccess } from "../../viewer/use-live-screen-access";
import { useViewSandboxReader } from "../../viewer/use-view-sandbox";

import { useStageSource } from "./stage-source";
import type { SourceHandoff } from "./stage-source";

/** What the stage decides on, and what the package mounts once it can. */
export interface ViewerCatalogue {
  access: CatalogueAccess;
  state: StageCatalogue;
  hosted?: HostedCatalogue;
  publication?: Publication;
  liveOrigin?: string;
  /** The screens that the stage shows, once its catalogue is ready. */
  shown?: ShownScreens;
  source?: ReturnType<typeof useStageSource>;
  /** The start of live screens, which the package gets over stored screens. */
  liveStart?: ViewerLiveStart;
}

/** `screens` once the stage's own rule says that it shows them. */
function onceReady(
  { access, state }: Pick<ViewerCatalogue, "access" | "state">,
  screens: ShownScreens,
): Pick<ViewerCatalogue, "shown"> {
  return catalogueReadiness(access.state, state).kind === "ready"
    ? { shown: screens }
    : {};
}

/**
 * The ready publication's access exchange and catalogue source. The exchange
 * comes first, so a private catalogue's index and details are read only with
 * a confirmed cookie; a public catalogue skips it and is read without one.
 */
function usePublishedCatalogue(
  project: Project,
  publication: Publication | undefined,
): ViewerCatalogue {
  const credentialed = project.visibility === "private";
  const access = useCatalogueAccess({
    projectId: project.id,
    publicationId: publication?.id ?? "",
    required: credentialed,
    enabled: publication?.state === "ready",
  });
  const origin = publication?.catalogueUrl ?? undefined;
  const { source, state } = useCatalogueSource(
    origin === undefined || publication === undefined
      ? undefined
      : {
          origin,
          credentialed,
          projectId: project.id,
          publicationId: publication.id,
        },
    accessOpen(access.state),
  );
  const read = state.read;
  return {
    access,
    state,
    ...(publication?.state === "ready"
      ? onceReady(
          { access, state },
          { kind: "published", sha: shortSha(publication.headSha) },
        )
      : {}),
    hosted:
      source !== undefined && read.status === "ready"
        ? {
            kind: "publication",
            source,
            index: read.index,
            detail: read.detail,
            transport: read.transport,
          }
        : undefined,
  };
}

/**
 * The catalogue of the stage. Live screens over stored screens keep the
 * stored catalogue on the stage until their access is granted; a refused or
 * blocked access, or a version failure, keeps the stored screens and fails
 * the live start, whose Try again exchanges a new grant and starts again.
 * `liveScreens` hears whose live screens the viewer installed.
 */
export function useViewerCatalogue(
  project: Project,
  entry: ViewerEntry,
  holdReady: boolean,
  liveScreens: LiveScreens,
  liveStart?: ViewerLiveStart,
  address?: {
    key: string;
    reference: PublicationRef | undefined;
    handoff?: SourceHandoff;
  },
): ViewerCatalogue {
  const requested = useRequestedCatalogue(
    project,
    entry,
    holdReady,
    liveScreens,
    liveStart,
  );
  const shownEntry =
    entry.kind === "view-sandbox" &&
    requested.hosted?.kind !== "live" &&
    entry.stored
      ? { kind: "publication" as const, publication: entry.stored }
      : entry;
  const source = useStageSource(
    address?.key ?? project.id,
    { entry: shownEntry, publicationRef: address?.reference },
    address?.handoff,
  );
  const { installed } = source;
  const shown = installed && liveScreenSandbox(installed.scope.entry);
  const shownKey = shown && liveScreensKey(shown);
  useEffect(() => liveScreens.install(shownKey), [liveScreens, shownKey]);
  useViewSandboxReader(
    project.id,
    shown && "viewSandboxId" in shown ? shown.viewSandboxId : undefined,
  );
  return { ...requested, source };
}

/** The stored render an entry uses or keeps under its live screens. */
export function entryPublication(entry: ViewerEntry): Publication | undefined {
  const stage = entry.kind === "agent-branch" ? entry.stage : entry;
  if (stage.kind === "publication") return stage.publication;
  if (entry.kind === "view-sandbox") return entry.stored;
  return undefined;
}

function useRequestedCatalogue(
  project: Project,
  entry: ViewerEntry,
  holdReady: boolean,
  liveScreens: LiveScreens,
  liveStart?: ViewerLiveStart,
): ViewerCatalogue {
  const publication = entryPublication(entry);
  const sandbox = liveScreenSandbox(entry);
  const published = usePublishedCatalogue(project, publication);
  const live = useLiveScreenAccess(project.id, sandbox, holdReady, liveScreens);
  const { state, retry, report, failure, failSource } = live;
  const granted =
    sandbox !== undefined && state.status === "granted" && !failure
      ? state
      : undefined;
  const stored = entry.kind === "view-sandbox" ? entry.stored : undefined;
  if (sandbox === undefined || (stored && !granted)) {
    const failed = state.status === "refused" || state.status === "blocked";
    return {
      ...published,
      publication,
      ...(stored && (failed || failure)
        ? {
            liveStart: {
              state: "failed",
              start: () => {
                retry();
                liveStart?.start();
              },
            },
          }
        : liveStart
          ? { liveStart }
          : {}),
    };
  }

  const opened = {
    access: { state, retry },
    state: {
      read: { status: state.status === "granted" ? "ready" : "idle" },
      failure,
    },
  } as const;
  return {
    ...opened,
    ...onceReady(opened, { kind: "live" }),
    liveOrigin: "origin" in state ? state.origin : undefined,
    ...(granted
      ? {
          hosted: {
            kind: "live",
            origin: granted.origin,
            transport: granted.transport,
            onError: report,
            onSourceFailure: stored ? failSource : undefined,
          },
        }
      : {}),
    ...(stored
      ? { liveStart: { state: "starting", start: liveStart?.start ?? retry } }
      : {}),
  };
}
