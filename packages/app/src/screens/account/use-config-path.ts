import { useCallback, useEffect, useState } from "react";

import { listConfigPaths } from "../../data/installations";
import { useResource } from "../../data/use-resource";

import {
  chooseConfigPath,
  chooseConfigRepository,
  configPathChoice,
  configPathMode,
  configPathValue,
  customConfigPathValue,
  detectedConfigPaths,
  editConfigPath,
  foundConfigPaths,
  initialConfigPath,
  readingConfigPaths,
  settleConfigPaths,
} from "./config-path";

/**
 * The repository step's Config path for the chosen repository: the path to
 * send, the paths found, what the select holds, what the Custom path field
 * holds, whether the read runs, and what the reader does to them. Each
 * repository the screen passes is read for its config paths, and the read
 * fills the select under the rule of `config-path.ts`. The read has no
 * invalidation scope: a settings write that reads the workspace again must
 * not fill the select a second time.
 */
export function useConfigPath(
  chosen: string,
  draft?: Parameters<typeof initialConfigPath>[1],
) {
  const [state, setState] = useState(() => initialConfigPath(chosen, draft));
  // A new choice adjusts the state during this render, so a found path the
  // reader chose goes before the screen can send it with the new repository.
  // React renders again at once with the adjusted state; the guard ends the
  // loop, because the adjusted state holds `chosen`.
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

  const choose = useCallback(
    (choice: string) =>
      setState((current) => chooseConfigPath(current, choice)),
    [],
  );
  const edit = useCallback(
    (value: string) => setState((current) => editConfigPath(current, value)),
    [],
  );
  return {
    value: configPathValue(state),
    mode: configPathMode(state),
    found: foundConfigPaths(state),
    choice: configPathChoice(state),
    custom: customConfigPathValue(state),
    reading: readingConfigPaths(state),
    choose,
    edit,
  };
}
