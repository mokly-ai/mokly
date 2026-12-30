import type { Project, PullRequest, Session, Workspace } from "../../api/types";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { Thread } from "../../data/threads";
import type { Resource } from "../../data/use-resource";
import type { ProjectRead } from "../app/project-route";

/** The route's data and address that the viewer screen uses. */
export interface ViewerScreenProps {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  /** The project read's own answers, which a spent refusal writes into. */
  projectRead: ProjectRead;
  /** Workspace chrome and the owner-only upgrade action when needed. */
  workspace: Resource<Workspace>;
  onRetryWorkspace: () => void;
  publicationId?: string;
  /** The reference that the address names; a project address names none. */
  publicationRef?: PublicationRef;
  /** The thread that the address names, whose branch `publicationRef` is. */
  thread?: Thread;
  /** The one commit of `publicationRef` that the address names. */
  commit?: string;
  pullRequest?: PullRequest;
  /** The route's pull request list, which the entry reads its row from. */
  pullRequests?: Resource<PagedItems<PullRequest>>;
  /** A build address names one build and no publication. */
  buildId?: string;
}
