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
 * The repository step's Config path: what the field holds, the detected paths
 * it offers, and the three things that change it. `choose` takes each
 * repository the reader chooses and reads that repository's config paths. The
 * field stays editable while the read runs, and the read fills it under the
 * rule of `config-path.ts`. The read has no invalidation scope: a settings
 * write that reads the workspace again must not fill the field a second time.
 */
export function useConfigPath() {
  const [state, setState] = useState(initialConfigPath);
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

  const choose = useCallback(
    (chosen: string) =>
      setState((current) => chooseConfigRepository(current, chosen)),
    [],
  );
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
    choose,
    edit,
    pick,
  };
}
