import { useCallback, useEffect, useState } from "react";

import { listConfigPaths } from "../../data/installations";
import { useResource } from "../../data/use-resource";

import {
  chooseConfigRepository,
  detectedConfigPaths,
  editConfigPath,
  initialConfigPath,
  offeredConfigPaths,
  pickConfigPath,
  settleConfigPaths,
} from "./config-path";

/**
 * The repository step's Config path for the chosen repository: what the field
 * holds, the detected paths it offers, and the two things the reader does to
 * it. Each repository the screen passes is read for its config paths. The
 * field stays editable while the read runs, and the read fills it under the
 * rule of `config-path.ts`. The read has no invalidation scope: a settings
 * write that reads the workspace again must not fill the field a second time.
 */
export function useConfigPath(chosen: string) {
  const [state, setState] = useState(initialConfigPath);
  // A new choice adjusts the state during this render, so an unedited field
  // goes back to the default before the screen can send it with the new
  // repository. React renders again at once with the adjusted state; the
  // guard ends the loop, because the adjusted state holds `chosen`.
  if (state.repositoryId !== chosen)
    setState(chooseConfigRepository(state, chosen));
  const { repositoryId } = state;
  const read = useResource(
    () => listConfigPaths(repositoryId),
    "config-paths:" + repositoryId,
    repositoryId !== "",
  );
  // The hook answers loading for a state another key holds, so a settled
  // state here is always the read of `repositoryId`.
  const settled = read.state;
  useEffect(() => {
    const paths = detectedConfigPaths(settled);
    if (paths !== undefined)
      setState((current) => settleConfigPaths(current, repositoryId, paths));
  }, [settled, repositoryId]);

  const edit = useCallback(
    (value: string) => setState((current) => editConfigPath(current, value)),
    [],
  );
  const pick = useCallback(
    (path: string) => setState((current) => pickConfigPath(current, path)),
    [],
  );
  return {
    value: state.value,
    offered: offeredConfigPaths(state),
    edit,
    pick,
  };
}
