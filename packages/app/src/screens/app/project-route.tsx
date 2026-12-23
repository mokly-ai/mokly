import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";

import type { Project, Session } from "../../api/types";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { StateMessage } from "../../components/page-parts";
import { getProjectBySlug } from "../../data/projects";
import {
  workspaceResourceScope,
  projectResourceScope,
} from "../../data/resource-invalidation";
import { useResource } from "../../data/use-resource";
import {
  replaceAddress,
  useAddressPathname,
  useAddressSearch,
} from "../../navigation/address";
import { canonicalProjectAddress } from "../../navigation/canonical";
import { dashboardPath } from "../../navigation/paths";
import { readQuery } from "../../navigation/query";
import { RequireSession, ToSignIn, WithReader } from "../../session/guard";
import { AccountShell } from "../account/account-shell";
import type { WaitingIdentity } from "../account/account-shell";

import { closesProject, readerIdentity } from "./project-access";

/**
 * The project read's own answers, for a screen that learns a newer project
 * fact than the read on screen holds, such as a write's refusal.
 */
export interface ProjectRead {
  /** Store the spent fact that a write's refusal gave, over the read on screen. */
  writeSpent: (spent: NonNullable<Project["agentMinutesSpent"]>) => void;
  /**
   * Read the project again in the background. A failed read keeps the value
   * on screen, and a newer `set` or read wins over an older answer.
   */
  recheck: () => void;
}

interface ProjectRouteInput<Reader extends Session | undefined> {
  workspaceSlug: string;
  projectSlug: string;
  /** The heading over a project read that failed. */
  title: string;
  /**
   * The destination's waiting layout, which the session read, the project
   * read and the replacement of a moved project's address all draw, for the
   * identity the header draws then. A missing project draws it too, until a
   * signed-in reader is sent to `/dashboard`.
   */
  waiting: (identity: WaitingIdentity) => ReactNode;
  children: (input: {
    session: Reader;
    project: Project;
    projectRead: ProjectRead;
  }) => ReactNode;
}

function Resolved<Reader extends Session | undefined>({
  workspaceSlug,
  projectSlug,
  session,
  title,
  waiting,
  children,
}: ProjectRouteInput<Reader> & { session: Reader }) {
  const router = useRouter();
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const project = useResource(
    () => getProjectBySlug(workspaceSlug, projectSlug),
    `project-slug:${workspaceSlug}:${projectSlug}`,
    true,
    (value) => [
      workspaceResourceScope(value.workspaceId),
      projectResourceScope(value.id),
    ],
  );
  const { set } = project;
  const held =
    project.state.status === "ready" ? project.state.value : undefined;
  const latest = useRef(held);
  useEffect(() => {
    latest.current = held;
  });
  // Each write and each read again takes a turn. Only the newest may answer.
  const turn = useRef(0);
  const projectRead = useMemo(
    (): ProjectRead => ({
      writeSpent(spent) {
        const value = latest.current;
        if (value === undefined) return;
        turn.current += 1;
        set({ ...value, agentMinutesSpent: spent });
      },
      recheck() {
        const mine = (turn.current += 1);
        getProjectBySlug(workspaceSlug, projectSlug).then(
          (value) => {
            if (turn.current === mine) set(value);
          },
          () => undefined,
        );
      },
    }),
    [set, workspaceSlug, projectSlug],
  );
  const closed =
    project.state.status === "error" &&
    closesProject(project.state.error, session);
  const signedIn = session !== undefined;
  const moved =
    project.state.status === "ready" &&
    (project.state.value.canonicalWorkspaceSlug !== workspaceSlug ||
      project.state.value.canonicalSlug !== projectSlug);
  const shownError =
    project.state.status === "error" && !closed
      ? project.state.error
      : undefined;

  useEffect(() => {
    if (closed && signedIn) router.replace(dashboardPath);
  }, [closed, signedIn, router]);

  useEffect(() => {
    if (project.state.status !== "ready" || !moved) return;
    replaceAddress(
      router,
      canonicalProjectAddress(
        pathname,
        search,
        project.state.value.canonicalWorkspaceSlug,
        project.state.value.canonicalSlug,
      ),
    );
  }, [moved, pathname, project.state, router, search]);

  if (project.state.status === "ready" && !moved) {
    return (
      <>{children({ session, project: project.state.value, projectRead })}</>
    );
  }
  if (closed && !signedIn) return <ToSignIn />;
  if (!shownError) return <>{waiting(readerIdentity(session))}</>;
  return (
    <AccountShell
      screen="app-project"
      title={title}
      identity={readerIdentity(session)}
    >
      <StateMessage
        title="This project couldn’t load"
        error
        details={<ErrorDetails reference={shownError.requestId} />}
        action={
          <Action
            label="Try again"
            tone="primary"
            icon="retry"
            onPress={project.reload}
          />
        }
      />
    </AccountShell>
  );
}

/**
 * Resolve one project slug route for any reader before rendering its terminal
 * screen. A reader who is not signed in reads a public project. An answer
 * that closes the project sends them to sign in with the whole address to
 * return to, and so does a `settings` query, because settings need an
 * account. What the route holds belongs to one reader, so it starts again
 * when the reader signs out, in or in as another.
 */
export function PublicProjectRoute(
  input: ProjectRouteInput<Session | undefined>,
) {
  const settings = readQuery(useAddressSearch()).settings !== undefined;
  return (
    <WithReader waiting={input.waiting({ kind: "waiting" })}>
      {(session) =>
        session || !settings ? (
          <Resolved
            key={session?.user.id ?? "signed-out"}
            {...input}
            session={session}
          />
        ) : (
          <ToSignIn />
        )
      }
    </WithReader>
  );
}

/** The same resolution for a screen that needs the reader signed in. */
export function ProjectRoute(input: ProjectRouteInput<Session>) {
  return (
    <RequireSession waiting={input.waiting({ kind: "waiting" })}>
      {(session) => <Resolved {...input} session={session} />}
    </RequireSession>
  );
}
