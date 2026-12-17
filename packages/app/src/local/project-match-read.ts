import { asApiError } from "../api/errors";
import type { AccountProject, Project } from "../api/types";
import { getProject, listAccountProjects } from "../data/projects";

import { canonicalRepository, matchesProject } from "./project-match";
import type { ProjectMatchRepository } from "./project-match";

interface ProjectReads {
  listAccountProjects: () => Promise<AccountProject[]>;
  getProject: (id: string) => Promise<Project>;
}

async function readProject(
  reads: ProjectReads,
  id: string,
): Promise<Project | null> {
  try {
    return await reads.getProject(id);
  } catch (error) {
    if (asApiError(error)?.code === "not-found") return null;
    throw error;
  }
}

/**
 * The first readable project, in the order of the account list, that the
 * checkout's origin and configuration name. Each batch of reads ends before
 * the next starts, so a batch with a match ends the reads.
 */
export async function readProjectMatch(
  repository: ProjectMatchRepository,
  reads: ProjectReads = { listAccountProjects, getProject },
): Promise<Project | null> {
  const { origin } = repository;
  if (origin === null || canonicalRepository(origin) === null) return null;
  const listed = await reads.listAccountProjects();
  const limit = 4;
  for (let start = 0; start < listed.length; start += limit) {
    const batch = listed.slice(start, start + limit);
    const projects = await Promise.all(
      batch.map(({ id }) => readProject(reads, id)),
    );
    const match = projects.find(
      (project) => project !== null && matchesProject(repository, project),
    );
    if (match) return match;
  }
  return null;
}
