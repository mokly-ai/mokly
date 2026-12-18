import type {
  LocalCheckout,
  LocalRepositories,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import { useProjectMatch } from "../../local/use-project-match";
import { LocalSwitcherPanel } from "../../viewer/local/local-switcher";
import type { CloudActions } from "../../viewer/local/local-switcher-cloud";
import { RepositoriesPanel } from "../../viewer/local/repositories-panel";
import type { AddFlow } from "../../viewer/local/repositories-panel";
import { ViewerPanel } from "../../viewer/panel";
import type { LocalPanelId } from "../../viewer/selection";

/** The title of each panel that local mode opens over a checkout. */
const titles: Record<LocalPanelId, string> = {
  repositories: "Repositories",
  switcher: "Branches and checkouts",
};

/** What the open panel of a checkout needs; the screen owns all of it. */
export interface LocalPanelInput {
  panel: LocalPanelId;
  snapshot: LocalRepositories;
  repository: LocalRepository;
  checkout: LocalCheckout;
  flow: AddFlow;
  actions: CloudActions;
  onOpenCheckout: (checkoutId: string) => void;
  onClose: () => void;
}

/**
 * The one overlay that a local slot opens: Repositories from the
 * repository control, and the switcher from the checkout pill. The match of
 * the checkout's project is read only while the switcher is open.
 */
export function LocalPanelHost(input: LocalPanelInput) {
  const { panel, repository, checkout } = input;
  const match = useProjectMatch(
    { origin: checkout.origin, configPath: repository.configPath },
    panel === "switcher",
  );
  return (
    <ViewerPanel id={panel} title={titles[panel]} onClose={input.onClose}>
      {panel === "repositories" && (
        <RepositoriesPanel
          snapshot={input.snapshot}
          currentFolder={repository.folder}
          onOpen={input.onOpenCheckout}
          flow={input.flow}
        />
      )}
      {panel === "switcher" && (
        <LocalSwitcherPanel
          repository={repository}
          currentId={checkout.id}
          homeFolder={input.snapshot.homeFolder}
          match={match}
          onOpenCheckout={input.onOpenCheckout}
          actions={input.actions}
        />
      )}
    </ViewerPanel>
  );
}
