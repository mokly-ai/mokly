import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { createElement } from "react";

import { useViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import type { ViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import { catalogueReads } from "../../viewer/catalogue-source.web";
import type { ViewerEntry } from "../../viewer/entry";
import { defaultSelection } from "../../viewer/host";
import {
  liveScreenSandbox,
  liveScreensKey,
} from "../../viewer/live-screen-access";
import type { LiveScreens } from "../../viewer/live-screens";
import { CatalogueSourceContext } from "../../viewer/source-context";
import { createCatalogueSources } from "../../viewer/source-store";

import { owner, project as privateProject } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

/** The screen that the stage selects. */
export const screen = "guide";
// A public project reads its stored screens with no access exchange.
const project = { ...privateProject, visibility: "public" } as const;
const selection = { ...defaultSelection, screen, viewport: "desktop" } as const;

/** Report the read of an entry's sandbox, as the hook of its reads does. */
export function reportRead(liveScreens: LiveScreens, entry: ViewerEntry) {
  const sandbox = liveScreenSandbox(entry);
  const link =
    entry.kind === "agent-branch"
      ? entry.branch.sandbox.link
      : entry.kind === "view-sandbox" && entry.sandbox.kind === "live"
        ? entry.sandbox.sandbox.sandbox.link
        : undefined;
  if (sandbox)
    liveScreens.retry.read(liveScreensKey(sandbox), link?.online === true);
}

/** The real stage and viewer of one entry, as the viewer screen mounts them. */
export async function loadStage(
  liveScreens: LiveScreens,
  shows: (catalogue: ViewerCatalogue) => void,
) {
  const modules = registerViewerModules();
  const [{ ViewerHost }, { stageView }] = await Promise.all([
    import("../../viewer/published.web"),
    import("../../viewer/stage-view"),
  ]).finally(() => modules.deregister());
  const sources = createCatalogueSources(catalogueReads());
  const noop = () => undefined;
  const theme = paletteUiTheme("light");
  interface StageProps {
    entry: ViewerEntry;
    holdReady: boolean;
  }
  function Inner({ entry, holdReady }: StageProps) {
    const catalogue = useViewerCatalogue(
      project,
      entry,
      holdReady,
      liveScreens,
    );
    shows(catalogue);
    const view = stageView({
      entry,
      project,
      workspace: owner,
      access: catalogue.access.state,
      catalogue: catalogue.state,
      liveOrigin: catalogue.liveOrigin,
      isPullRequest: false,
      named: false,
      member: true,
      build: { status: "idle" },
      actions: {
        onChoose: noop,
        onRetryEntry: noop,
        onRetryWorkspace: noop,
        onRetryAccess: catalogue.access.retry,
        onRetryBuild: noop,
        onCancelled: noop,
        onReload: noop,
        onOpenBilling: noop,
      },
    });
    return createElement(SharedUiThemeProvider, {
      theme,
      children: createElement(ViewerHost, {
        catalogue: catalogue.hosted,
        selection,
        status: view.status,
        stageMessage: view.message,
        theme: "light",
        holdReady,
        liveStart: catalogue.liveStart,
        sourceTag: catalogue.source?.tag,
        onSourceChange: catalogue.source?.onSourceChange,
        onSourceClear: catalogue.source?.clear,
      }),
    });
  }
  return function Stage(props: StageProps) {
    return createElement(CatalogueSourceContext.Provider, {
      value: sources,
      children: createElement(Inner, props),
    });
  };
}
