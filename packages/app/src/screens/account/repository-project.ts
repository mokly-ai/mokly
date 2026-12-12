import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

import { unexpectedError } from "../../api/errors";
import type { Repository } from "../../api/types";
import { projectSetupPath } from "../../navigation/paths";
import { useWrite } from "../../settings/write";

import type { SetupAnswers } from "./setup-answers";

/**
 * The one write that creates the repository step's project from the chosen
 * repository and the step's answers, and opens the finished project. A
 * refusal belongs to the address it was made for, so changing the slug takes
 * it away.
 */
export function useRepositoryProject(
  chosen: Repository | undefined,
  { configPath, slug, create }: SetupAnswers,
) {
  const router = useRouter();
  const slugValue = slug.value;
  // The project the setup step is addressed by, which only the answer knows.
  // Opening it is the write's `done`, so a step that cannot be opened is never
  // reported as a request that failed.
  const created = useRef("");
  const attemptedSlug = useRef("");
  const openSetup = useCallback(() => {
    router.replace(created.current);
  }, [router]);
  const write = useWrite(
    openSetup,
    chosen !== undefined &&
      configPath.value.trim().length > 0 &&
      slugValue.length > 0,
  );
  useEffect(() => {
    if (write.error && attemptedSlug.current !== slugValue) write.clearError();
  }, [slugValue, write]);

  const submit = useCallback(
    () =>
      write.run(async () => {
        if (chosen === undefined) throw unexpectedError();
        attemptedSlug.current = slugValue;
        const project = await create({ repositoryId: chosen.id });
        created.current = projectSetupPath(project.workspaceSlug, project.slug);
      }),
    [write, chosen, slugValue, create],
  );
  return { write, submit };
}
