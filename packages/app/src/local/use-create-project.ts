import { useCallback, useEffect, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";
import { listWorkspaces } from "../data/workspaces";
import {
  createWorkspacePath,
  workspaceNewProjectPath,
} from "../navigation/paths";

/**
 * Where Create project leads: the create-project step of the reader's first
 * workspace, or the workspace step while the reader has no workspace.
 */
export async function createProjectHref(): Promise<string> {
  const [first] = await listWorkspaces();
  return first === undefined
    ? createWorkspacePath
    : workspaceNewProjectPath(first.slug);
}

/**
 * Create project for a repository that matches no project: a press reads the
 * reader's workspaces and follows where Create project leads. The control
 * waits while the read runs, and a failed read gives its error, which the
 * control draws as a refused write.
 */
export function useCreateProject(follow: (href: string) => void) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ApiError>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const press = useCallback(() => {
    if (working) return;
    setWorking(true);
    setError(undefined);
    createProjectHref().then(
      (href) => {
        if (!mounted.current) return;
        setWorking(false);
        follow(href);
      },
      (caught: unknown) => {
        if (!mounted.current) return;
        setWorking(false);
        setError(asApiError(caught) ?? unexpectedError());
      },
    );
  }, [follow, working]);
  return { press, working, error };
}
