import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import { CatalogueLinks } from "../../../components/catalogue-links";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import { useMockupRenderContext } from "../../../render-context";

import { AccountMenu, MorePopover, MoreSheetRows } from "./account-menu";
import { accountMenuPath } from "./account-trigger";
import { ViewerChrome } from "./chrome";
import { ViewerPanelScreen } from "./screen";
import { viewerSettingsPath } from "./settings-screen";

/** The ready viewer that the menus open over, and that Close returns to. */
const viewerPath = "product/viewer/standalone";

/** The same menus opened by an operator, whose account menu holds Operator. */
export const operatorMenuPath = "product/viewer/standalone/operator-menu";

/**
 * Where the menus' items lead in the catalogue, in their order. Settings
 * opens the settings dialog on its index, because it names no pane; Operator
 * opens the operator section on its overview; Docs and Changelog open the
 * site's pages; Sign out ends on sign-in. The last link shows the dialog's
 * Canvas look over the viewer, on a pane that its rail opens.
 */
function MenuDestinations({ operator }: { operator: boolean }) {
  return (
    <CatalogueLinks>
      <MockLink to="product/settings/sections">Settings</MockLink>
      {operator && <MockLink to="product/operator/overview">Operator</MockLink>}
      <MockLink to="design/site/docs">Docs</MockLink>
      <MockLink to="design/site/changelog">Changelog</MockLink>
      <MockLink to="product/account/sign-in">Sign in</MockLink>
      <MockLink to={viewerSettingsPath}>Settings dialog, Members pane</MockLink>
    </CatalogueLinks>
  );
}

/**
 * The account menu open over the ready viewer. A desktop drawing draws both
 * bars for the switch in `viewer-bar.css` to show one, so it opens the account
 * menu under the full bar's avatar and More under the compact bar's More,
 * each in a layer that only its composition shows. Both are non-modal
 * popovers, so the viewer beneath stays the page, with its own heading and
 * landmark. A phone opens More as a bottom sheet over the inert viewer,
 * exactly as a panel opens, so the sheet takes the document's main landmark
 * and heading.
 */
function AccountMenuPage({
  viewport,
  operator,
}: {
  viewport: Viewport;
  operator: boolean;
}) {
  const { colorScheme } = useMockupRenderContext();
  const screen = operator ? operatorMenuPath : accountMenuPath;
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={viewerPath}
          state="default"
          viewport={viewport}
          title="More"
          close={viewerPath}
          screen={screen}
        >
          <MoreSheetRows scheme={colorScheme} operator={operator} />
        </ViewerPanelScreen>
        <MenuDestinations operator={operator} />
      </>
    );
  return (
    <>
      <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
        <ViewerChrome
          viewport={viewport}
          heading={sample.project + " · " + publication.branch}
          published
        />
        <div className="fo-canvas-menu-layer fo-full-bar-only">
          <AccountMenu scheme={colorScheme} operator={operator} />
        </div>
        <div className="fo-canvas-menu-layer fo-compact-bar-only">
          <MorePopover scheme={colorScheme} operator={operator} />
        </div>
      </div>
      <MenuDestinations operator={operator} />
    </>
  );
}

/** The menus of a reader who is not an operator. */
export function ViewerAccountMenuScreen({ viewport }: { viewport: Viewport }) {
  return <AccountMenuPage viewport={viewport} operator={false} />;
}

/** The menus of an operator: Operator stands beneath Settings in each. */
export function ViewerOperatorMenuScreen({ viewport }: { viewport: Viewport }) {
  return <AccountMenuPage viewport={viewport} operator />;
}
