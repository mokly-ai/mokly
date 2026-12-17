import type {
  LocalCheckout,
  LocalRepository,
  RepositoryIdentity,
} from "../../../desktop/src/local-bridge";
import type { Project } from "../api/types";

export interface ProjectMatchRepository {
  origin: LocalCheckout["origin"];
  configPath: LocalRepository["configPath"];
}

function asciiLowercase(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

/**
 * The identity spelling stored on a cloud project, or null for an identity
 * that no project can store: GitHub has no nested owners, so the platform
 * reads `github.com/group/sub/name` as no identity at all.
 */
export function canonicalRepository(origin: RepositoryIdentity): string | null {
  const host = asciiLowercase(origin.host);
  const path = asciiLowercase(`${origin.owner}/${origin.name}`);
  if (host !== "github.com") return `${host}/${path}`;
  return origin.owner.includes("/") ? null : path;
}

/** Whether the checkout's origin and configuration name this project. */
export function matchesProject(
  checkout: ProjectMatchRepository,
  project: Pick<Project, "repository" | "configPath">,
): boolean {
  const canonical =
    checkout.origin === null ? null : canonicalRepository(checkout.origin);
  return (
    canonical !== null &&
    checkout.configPath === project.configPath &&
    canonical === asciiLowercase(project.repository)
  );
}
