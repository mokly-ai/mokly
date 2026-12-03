import { useEffect, useState } from "react";

import type { Visibility, Workspace } from "../../api/types";

import {
  keepSetupDraft,
  readSetupDraft,
  startingConfigPath,
} from "./setup-draft";
import type { SetupDraft, SetupForm } from "./setup-draft";
import { planDefault } from "./visibility-choice";

/**
 * One setup form's answers, which open as the reader left them in this tab:
 * the repository, the config path and the visibility the reader chose. A
 * visibility the reader has not chosen is the plan's default, so it follows
 * the workspace when the plan changes. `restoredSlug` is a slug the reader
 * edited, which the form's slug field opens with.
 */
export function useSetupAnswers(form: SetupForm, workspace: Workspace) {
  const [draft] = useState(() => readSetupDraft(form, workspace.id));
  const [repository, setRepository] = useState(draft?.repository ?? "");
  const [configPath, setConfigPath] = useState(
    draft?.configPath ?? startingConfigPath,
  );
  const [chosenVisibility, chooseVisibility] = useState<Visibility | undefined>(
    draft?.visibility,
  );
  return {
    repository,
    setRepository,
    configPath,
    setConfigPath,
    chosenVisibility,
    chooseVisibility,
    visibility: chosenVisibility ?? planDefault(workspace.plan),
    restoredSlug: draft?.slug,
  };
}

/**
 * Keep one form's answers in this tab each time they change, so a reload, the
 * full-screen Billing route or Checkout brings the reader back to them. The
 * form forgets them once it creates the project.
 */
export function useKeptSetupDraft(
  form: SetupForm,
  workspaceId: string,
  { repository, configPath, slug, visibility }: SetupDraft,
): void {
  useEffect(() => {
    keepSetupDraft(form, workspaceId, {
      repository,
      configPath,
      ...(slug === undefined ? {} : { slug }),
      ...(visibility === undefined ? {} : { visibility }),
    });
  }, [form, workspaceId, repository, configPath, slug, visibility]);
}
