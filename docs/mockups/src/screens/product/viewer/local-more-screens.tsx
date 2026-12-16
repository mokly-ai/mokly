import type { Viewport } from "@mokly/mokly";

import { localRepository, shownCheckout } from "../../../fixtures/local-mode";
import { useMockupRenderContext } from "../../../render-context";
import { LocalGlyph } from "../local-icons";
import { MacWindowControls, macWindowClass } from "../mac-window";

import { AccountMenu, MorePopover, MoreSheetRows } from "./account-menu";
import { localMorePath, localRepositoriesPath } from "./local-bar";
import { LocalLinks, LocalViewer, localPath } from "./local-viewer";
import { Menu } from "./menu-rows";
import { ViewerPanelScreen } from "./screen";

// status: "ahead" (local mode)

/**
 * Local mode's open More, as the cloud's account menu drawing draws its own:
 * the compact bar's More holds the repository in the cloud's project row,
 * which opens Repositories, then the account rows. History and Share are
 * left out, as on the full bar. A narrow Mac window opens it as a popover
 * under the compact bar's More, and the full bar's avatar opens the account
 * menu in the same drawing. A phone opens it as a bottom sheet over the inert
 * viewer.
 */

/** More's own row: the repository, which opens Repositories. */
function RepositoryRow({ marked }: { marked: boolean }) {
  return (
    <Menu
      label="More"
      marked={marked ? "repository" : undefined}
      rows={[
        {
          id: "repository",
          label: localRepository.name,
          glyph: <LocalGlyph name="folder" />,
          to: localRepositoriesPath,
        },
      ]}
    />
  );
}

/** Local mode's More, open over the checkout's live screens. */
export function LocalMoreScreen({ viewport }: { viewport: Viewport }) {
  const { colorScheme } = useMockupRenderContext();
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={localPath}
          state="default"
          viewport={viewport}
          title="More"
          close={localPath}
          screen={localMorePath}
          beneath={<LocalViewer viewport={viewport} layered />}
          macApp
        >
          <MoreSheetRows
            scheme={colorScheme}
            rows={<RepositoryRow marked={false} />}
          />
        </ViewerPanelScreen>
        <LocalLinks current={localMorePath} />
      </>
    );
  return (
    <>
      <div
        className={"folio-root fo-viewer-screen " + macWindowClass}
        data-mkc-screen={localMorePath}
      >
        <h1 className="fo-sr-only">
          {localRepository.name + " · " + shownCheckout.branch}
        </h1>
        <LocalViewer viewport={viewport} />
        <div className="fo-canvas-menu-layer fo-full-bar-only">
          <AccountMenu scheme={colorScheme} />
        </div>
        <div className="fo-canvas-menu-layer fo-compact-bar-only">
          <MorePopover scheme={colorScheme} rows={<RepositoryRow marked />} />
        </div>
        <MacWindowControls />
      </div>
      <LocalLinks current={localMorePath} />
    </>
  );
}
