import type {
  DesktopLocalBridge,
  LocalRepositories,
} from "../../../../desktop/src/local-bridge";
import { Action } from "../../components/action";
import { repositoryRows } from "../../local/local-rows";
import { useAddFlow } from "../../local/use-add-flow";
import { readRepositoryCheckouts } from "../../navigation/last-opened";
import { PanelList } from "../panels/panel-rows";

/** What an add offers its controls: the dialog and the call it waits on. */
export type AddFlow = ReturnType<typeof useAddFlow>;

/**
 * Add repository, which opens the folder dialog and then the step that the
 * folder's read leads to. It waits while the dialog and the read run.
 * Repositories offers it as its footer's action, and the desktop app's
 * Projects beside Create project and Create workspace.
 */
export function AddRepositoryAction({
  flow,
  tone,
}: {
  flow: AddFlow;
  tone?: "primary";
}) {
  return (
    <Action
      label="Add repository"
      tone={tone}
      size="md"
      icon="start"
      onPress={flow.chooseFolder}
      write={{ working: flow.working.choose, sendable: true }}
      operation="Choosing a folder"
      testID="local-add-repository"
    />
  );
}

/**
 * Add repository with its own add, for a host outside local mode: the
 * desktop app's Projects offers it beside Create project and Create
 * workspace.
 */
export function BridgeAddRepository({
  bridge,
}: {
  bridge: DesktopLocalBridge;
}) {
  return <AddRepositoryAction flow={useAddFlow(bridge)} />;
}

/**
 * The repositories that the app has, which the bar's repository control
 * opens over the checkout, as the cloud's project control opens Projects:
 * one row for each repository with its folder, the current one marked, and
 * Add repository.
 */
export function RepositoriesPanel({
  snapshot,
  currentFolder,
  onOpen,
  flow,
}: {
  snapshot: LocalRepositories;
  currentFolder: string;
  onOpen: (checkoutId: string) => void;
  flow: AddFlow;
}) {
  const rows = repositoryRows(
    snapshot.repositories,
    currentFolder,
    readRepositoryCheckouts(),
    { homeFolder: snapshot.homeFolder, open: onOpen },
  );
  return (
    <div className="fo-panel-stack">
      <PanelList label="Repositories" rows={rows} />
      <div className="fo-panel-foot">
        <AddRepositoryAction flow={flow} tone="primary" />
      </div>
    </div>
  );
}
