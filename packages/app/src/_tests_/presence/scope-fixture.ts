import { registerHooks } from "node:module";

import { createElement } from "react";
import type { ReactNode } from "react";

import type { PresenceLocation, Project, Session } from "../../api/types";
import type { ReaderPlace } from "../../presence/store";
import type { AgentBranchEntry } from "../../viewer/entry";
import type { ViewerUrlState } from "../../viewer/selection";
import { agentBranch } from "../data/agent-fixtures";
import { session } from "../session/fixture";
import { publication as makePublication } from "../viewer/fixtures";
import { registerViewerModules } from "../viewer/viewer-modules";

import { place, publication } from "./fixture";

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
  configPath: "mokly.config.json",
  visibility: "private",
  requireApproval: false,
  canAdmin: false,
  publishingAllowed: true,
  automaticBuilds: false,
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: true,
  agentMinutesSpent: null,
  version: 1,
};

const onHome: ReaderPlace = { publication, location: place("specs/home") };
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

interface AgentPageProps {
  live: boolean;
  session: Session | undefined;
  project?: Project;
  go: (next: ViewerUrlState, push: boolean) => void;
  open: (href: string) => void;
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

  function AgentPage({
    live,
    session,
    project = agentProject,
    go,
    open,
  }: AgentPageProps) {
    const publication = live ? undefined : startPublication;
    const entry: AgentBranchEntry = {
      kind: "agent-branch",
      branch: agentBranch({ projectId: project.id }),
      stage: publication
        ? { kind: "publication", publication }
        : { kind: "live" },
    };
    const address = useViewerAddressState(entry, publication, "/acme/web");
    const input = {
      session,
      project,
      entry,
      publication,
      address,
      placement: barPlacement(false),
      menu: { choice: undefined, choose: () => {} },
      menuOpen: false,
      go,
      open,
    };
    useViewerPresence(input);
    return null;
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
  };
}

export const loaded = load();
