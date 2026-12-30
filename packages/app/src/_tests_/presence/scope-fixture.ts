import { registerHooks } from "node:module";

import { createElement } from "react";
import type { ReactNode } from "react";

import type { PresenceLocation, Project, Session } from "../../api/types";
import type { AgentBranchEntry, ViewerEntry } from "../../viewer/entry";
import type { ViewerUrlState } from "../../viewer/selection";
import { agentBranch } from "../data/agent-fixtures";
import { session } from "../session/fixture";
import { publication as makePublication } from "../viewer/fixtures";
import { registerViewerModules } from "../viewer/viewer-modules";

import { place } from "./fixture";

// The scope and the hooks read the document's presence from `./document`. It
// resolves to the double, whose presence runs on the test's clock.
const double = new URL("./document-double.ts", import.meta.url).href;
registerViewerModules();
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier === "./document" &&
      context.parentURL?.includes("/src/presence/")
    )
      return { url: double, shortCircuit: true };
    return next(specifier, context);
  },
});

export const signedIn = session(false);
export const reader = signedIn.user.id;

/** A direct member can start agents even when builds are unavailable. */
export const project: Project = {
  id: "project",
  workspaceId: "workspace",
  workspaceSlug: "acme",
  slug: "web",
  name: "Web",
  repository: "acme/web",
  repositoryConnected: true,
  defaultBranch: "main",
  configPath: "mokly.config.json",
  visibility: "private",
  requireApproval: false,
  canAdmin: false,
  canComment: true,
  publishingAllowed: true,
  automaticBuilds: false,
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: true,
  agentMinutesSpent: null,
  version: 1,
};

const onHome = { kind: "ready", place: place("specs/home") } as const;
export const agentProject = { ...project, id: "agent-project" };
export const startPublication = makePublication({
  id: "start-publication",
  projectId: agentProject.id,
  pullRequest: {
    number: 4,
    title: "Publish agent start screens",
    author: null,
    url: "https://github.com/acme/web/pull/4",
  },
});

interface StagePageProps {
  go: (next: ViewerUrlState, push: boolean, navigation: string) => void;
  open: (href: string, navigation: string) => void;
}

interface AgentPageProps extends StagePageProps {
  live: boolean;
  session: Session | undefined;
  project?: Project;
}

/** The project's pages over the double, loaded once the hook is in place. */
async function load() {
  const { clock, documentPresence, made } = await import("./document-double");
  const { ProjectPresenceScope } = await import("../../presence/scope");
  const { PresenceWithoutPlace } = await import("../../presence/page");
  const { useViewerAddressState } =
    await import("../../screens/viewer/address-state");
  const { useViewerPresence } = await import("../../screens/viewer/presence");
  const { barPlacement } = await import("../../viewer/bar");
  const { usePresencePage, usePresencePlace, useProjectPresence } =
    await import("../../presence/use-presence");

  /** A viewer page of a project, which reports the screen it shows. */
  function ViewerPage(props: {
    projectId: string;
    viewer: string;
    member: boolean;
  }) {
    const { projectId, viewer, member } = props;
    usePresencePlace(useProjectPresence(projectId, viewer, member), onHome);
    return null;
  }

  /** A viewer page that also opens each place that presence asks it to. */
  function OpeningPage(props: {
    projectId: string;
    opened: PresenceLocation[];
  }) {
    const presence = useProjectPresence(props.projectId, reader, true);
    usePresencePage(presence, onHome, (at) => props.opened.push(at));
    return null;
  }

  /** A viewer page whose stage shows an entry, with the presence of its page. */
  function StagePage(
    props: StagePageProps & {
      entry: ViewerEntry;
      session: Session | undefined;
      project: Project;
    },
  ) {
    const { entry, session, project, go, open } = props;
    const stage = entry.kind === "agent-branch" ? entry.stage : entry;
    const publication =
      stage.kind === "publication" ? stage.publication : undefined;
    const address = useViewerAddressState(entry, publication, "/acme/web");
    useViewerPresence({
      session,
      project,
      entry,
      address,
      placement: barPlacement(false),
      menu: { choice: undefined, choose: () => {} },
      menuOpen: false,
      go,
      open,
    });
    return null;
  }

  function AgentPage({
    live,
    project = agentProject,
    ...rest
  }: AgentPageProps) {
    const entry: AgentBranchEntry = {
      kind: "agent-branch",
      branch: agentBranch({ projectId: project.id }),
      stage: live
        ? { kind: "live" }
        : { kind: "publication", publication: startPublication },
    };
    return createElement(StagePage, { ...rest, entry, project });
  }

  return {
    clock,
    /** The reader's presence of a project, held or still in its grace. */
    presenceOf: (projectId: string) => documentPresence.peek(projectId, reader),
    /** Each presence that the registry made of a project, in order. */
    madeOf: (projectId: string) =>
      made.filter((entry) => entry.projectId === projectId),
    /** The project's layout over one page, at an address of a project. */
    pages: (address: string, page: ReactNode, signedInReader?: string) =>
      createElement(ProjectPresenceScope, {
        project: address,
        reader: signedInReader,
        children: page,
      }),
    viewerPage: (projectId: string, viewer: string, member = true) =>
      createElement(ViewerPage, { projectId, viewer, member }),
    openingPage: (projectId: string, opened: PresenceLocation[]) =>
      createElement(OpeningPage, { projectId, opened }),
    settingsPage: (session: Session | undefined, shown = project) =>
      createElement(PresenceWithoutPlace, { session, project: shown }),
    agentPage: (props: AgentPageProps) => createElement(AgentPage, props),
    /** A viewer page of the project, signed in, whose stage shows an entry. */
    stagePage: (entry: ViewerEntry, page: StagePageProps) =>
      createElement(StagePage, {
        ...page,
        entry,
        session: signedIn,
        project,
      }),
  };
}

export const loaded = load();
