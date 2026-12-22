import type { Viewport } from "@mokly/mokly";

import { localCopy, repositories } from "../../../fixtures/local-mode";
import { Action } from "../page-parts";

import { localRepositoriesPath } from "./local-bar";
import { LocalLinks, LocalViewer, localPath } from "./local-viewer";
import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { ViewerPanelScreen } from "./screen";

// status: "ahead" (local mode)

/**
 * The repositories that the app has, which the bar's repository control
 * opens over the checkout's live screens, as the cloud's project control
 * opens Projects: one row for each repository, with its folder, the one Cal
 * reads marked Current, and Add repository, which opens the folder dialog
 * and then the read of the folder's configurations.
 */

/** Where Add repository leads: the read after the folder dialog. */
const addingPath = localPath + "/first-run/adding";

/**
 * One row for each repository. Another repository opens its last checkout,
 * which no drawing shows, so its row leads nowhere in the catalogue.
 */
function repositoryRows(): PanelRow[] {
  return repositories.map((repository, index) => ({
    id: "repository-" + repository.name,
    title: repository.name,
    detail: repository.folder,
    ...(index === 0 ? { current: true, mark: "Current" } : {}),
  }));
}

/** The Repositories panel over the local viewer in the Mac app's window. */
export function LocalRepositoriesScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <ViewerPanelScreen
        id="app/viewer/menus/projects"
        state="default"
        viewport={viewport}
        title={localCopy.repositories}
        close={localPath}
        screen={localRepositoriesPath}
        beneath={<LocalViewer viewport={viewport} layered />}
        macApp
      >
        <div className="fo-panel-stack">
          <PanelList label={localCopy.repositories} rows={repositoryRows()} />
          <div className="fo-panel-foot">
            <Action
              instance="local-add-repository"
              label={localCopy.addRepository}
              to={addingPath}
              tone="primary"
              size="md"
              icon="start"
            />
          </div>
        </div>
      </ViewerPanelScreen>
      <LocalLinks current={localRepositoriesPath} />
    </>
  );
}
