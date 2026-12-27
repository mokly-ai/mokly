import { useCallback, useEffect, useState } from "react";

import { asApiError } from "../../api/errors";
import type { Plan, Project, Visibility, Workspace } from "../../api/types";
import { createProject, suggestProjectSlug } from "../../data/projects";
import {
  useInvalidateResources,
  workspaceResourceScope,
} from "../../data/resource-invalidation";
import { useSuggestedSlug } from "../../data/use-slug-suggestion";
import type { Write } from "../../settings/write";

import type { SuggestedSlug } from "./project-address";
import { projectName } from "./project-name";
import {
  forgetSetupDraft,
  keepSetupDraft,
  readSetupDraft,
} from "./setup-draft";
import type { SetupForm } from "./setup-draft";
import { useConfigPath } from "./use-config-path";
import { planDefault, planGates } from "./visibility-choice";

/**
 * How the created project takes its repository: the installed repository it
 * links, by its API identifier, or the identity the Mokly CLI names it by.
 */
export type ProjectRepository =
  { repositoryId: string } | { repository: string };

/** One setup form's answers, as `useSetupAnswers` holds them. */
export interface SetupAnswers {
  repository: string;
  setRepository: (next: string) => void;
  configPath: ReturnType<typeof useConfigPath>;
  visibility: Visibility;
  chooseVisibility: (next: Visibility) => void;
  /**
   * The slug field: suggested from the repository and the config path, and
   * the reader's own once edited.
   */
  slug: SuggestedSlug;
  /**
   * Create the project from the answers as the form shows them, with the
   * repository it takes, and forget those answers once it is created. Newer
   * answers that the tab holds by then stay. A refused plan shows that the
   * workspace's plan changed under the open form, so the workspace is read
   * again, and the plan that it reports gates the form.
   */
  create: (projectRepository: ProjectRepository) => Promise<Project>;
}

/**
 * The answers of one setup form, which both forms take every answer from, so
 * each answer is one value for what the form shows, keeps and sends. A form
 * opens with the answers the reader left in this tab for the form, the
 * account and the workspace, and keeps them there each time they change, so a
 * reload, the full-screen Billing route or Checkout brings the reader back to
 * them. The visibility opens at the plan's default until the reader chooses,
 * and it stays as shown when the plan changes. The slug is suggested from the
 * repository and the config path; a slug the reader edited is kept, and it
 * opens again as the reader's own. Creating the project forgets the answers.
 */
export function useSetupAnswers({
  form,
  userId,
  workspace,
  repositoryName,
}: {
  form: SetupForm;
  userId: string;
  workspace: Workspace;
  /**
   * The name of the repository an answer names, which the slug is suggested
   * from and the project is named after, or "" while it names none.
   */
  repositoryName: (repository: string) => string;
}): SetupAnswers {
  const workspaceId = workspace.id;
  const [draft] = useState(() => readSetupDraft(userId, { form, workspaceId }));
  const [repository, setRepository] = useState(draft?.repository ?? "");
  const configPath = useConfigPath(
    form === "repository" ? repository : "",
    draft,
  );
  const [visibility, chooseVisibility] = useState<Visibility>(
    () => draft?.visibility ?? planDefault(workspace.plan),
  );

  const name = repositoryName(repository);
  const { value: path, mode: configPathMode } = configPath;
  const trimmedConfigPath = path.trim();
  const loadSuggestion = useCallback(
    () =>
      suggestProjectSlug(workspaceId, {
        repository: name,
        configPath: trimmedConfigPath,
      }),
    [workspaceId, name, trimmedConfigPath],
  );
  const slug = useSuggestedSlug(
    name.length > 0 && trimmedConfigPath.length > 0
      ? `${workspaceId}\n${name}\n${trimmedConfigPath}`
      : "",
    loadSuggestion,
    draft?.slug,
  );
  const slugValue = slug.value;
  const editedSlug = slug.edited ? slugValue : undefined;

  useEffect(() => {
    keepSetupDraft(
      userId,
      { form, workspaceId },
      {
        repository,
        configPath: path,
        configPathMode,
        ...(editedSlug === undefined ? {} : { slug: editedSlug }),
        visibility,
      },
    );
  }, [
    form,
    userId,
    workspaceId,
    repository,
    path,
    configPathMode,
    editedSlug,
    visibility,
  ]);

  const invalidate = useInvalidateResources();
  const create = useCallback(
    async (projectRepository: ProjectRepository) => {
      const key = { form, workspaceId };
      const sent = readSetupDraft(userId, key);
      const project = await createProject(workspaceId, {
        name: projectName(name),
        slug: slugValue,
        configPath: trimmedConfigPath,
        visibility,
        ...projectRepository,
      }).catch((caught: unknown) => {
        if (asApiError(caught)?.reason === "plan-required")
          invalidate([workspaceResourceScope(workspaceId)]);
        throw caught;
      });
      forgetSetupDraft(userId, key, sent);
      return project;
    },
    [
      form,
      userId,
      workspaceId,
      name,
      slugValue,
      trimmedConfigPath,
      visibility,
      invalidate,
    ],
  );

  return {
    repository,
    setRepository,
    configPath,
    visibility,
    chooseVisibility,
    slug,
    create,
  };
}

/**
 * A plan refusal belongs to Private on the plan that the form still showed as
 * Team. Once the form reads Free, its own gate says the same with the way on,
 * and Public needs no plan, so either one takes the refusal away.
 */
export function usePlanRefusal(
  { error, clearError }: Pick<Write, "error" | "clearError">,
  plan: Plan,
  visibility: Visibility,
): void {
  const answered = visibility === "public" || planGates(plan, visibility);
  useEffect(() => {
    if (error?.reason === "plan-required" && answered) clearError();
  }, [answered, clearError, error]);
}
