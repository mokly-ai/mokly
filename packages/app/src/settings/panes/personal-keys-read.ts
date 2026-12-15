import type { AccountProject, ApiKey } from "../../api/types";
import { listPersonalKeys } from "../../data/api-keys";
import { listAccountProjects } from "../../data/projects";

import type { ProjectChoice } from "./key-create";

/** The reader's keys, and the projects that a key can be limited to. */
export interface PersonalKeys {
  keys: ApiKey[];
  projects: ProjectChoice[];
}

/**
 * Label each project by its name when unique, or by its address when several
 * projects share that name.
 */
function projectChoices(projects: readonly AccountProject[]): ProjectChoice[] {
  const named = new Map<string, number>();
  for (const { name } of projects) named.set(name, (named.get(name) ?? 0) + 1);
  return projects.map((project) => ({
    value: project.id,
    label:
      (named.get(project.name) ?? 0) > 1
        ? `${project.workspaceSlug}/${project.slug}`
        : project.name,
  }));
}

/**
 * Every personal key of the reader, and every project they can open, through
 * a workspace membership or a direct grant, in the order the API lists them.
 * The picker offers those projects, and a key's row names the ones that limit
 * it by the same words.
 */
export async function readPersonalKeys(): Promise<PersonalKeys> {
  const [keys, projects] = await Promise.all([
    listPersonalKeys(),
    listAccountProjects(),
  ]);
  return { keys, projects: projectChoices(projects) };
}
